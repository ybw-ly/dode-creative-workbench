# -*- coding: utf-8 -*-
"""Feed fetcher/parser for frontier-radar (RSS 2.0 / Atom, stdlib only)."""
from __future__ import annotations

import concurrent.futures
import email.utils
import gzip
import json
import threading
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zlib
from datetime import datetime, timezone

from common import (UA, canonical_link, clean_html, clean_title, iso_now, now_ts, settings)
from db import init_db, kv_set, record_source, sync_sources, upsert_item

_REFRESH_LOCK = threading.Lock()
_STATE = {"running": False, "started_at": None, "finished_at": None, "current": 0,
          "total": 0, "inserted": 0, "fetched": 0, "ok_sources": 0, "failed_sources": 0,
          "results": [], "error": None}

_NS = {
    "content": "http://purl.org/rss/1.0/modules/content/",
    "dc": "http://purl.org/dc/elements/1.1/",
    "atom": "http://www.w3.org/2005/Atom",
    "media": "http://search.yahoo.com/mrss/",
}


def _local(tag: str) -> str:
    return str(tag or "").split("}", 1)[-1].lower()


def _find_text(el, names) -> str:
    for child in list(el):
        if _local(child.tag) in names:
            txt = "".join(child.itertext()).strip()
            if txt:
                return txt
    return ""


def _parse_date(raw: str):
    s = (raw or "").strip()
    if not s:
        return None
    try:
        dt = email.utils.parsedate_to_datetime(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp())
    except Exception:
        pass
    try:
        s2 = s.replace("Z", "+00:00").replace("z", "+00:00")
        if len(s2) >= 25 and s2[22] == ":":
            # strip timezone colon for old fromisoformat
            s2 = s2[:22] + s2[23:]
        dt = datetime.fromisoformat(s2)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp())
    except Exception:
        pass
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%Y/%m/%d %H:%M:%S", "%Y/%m/%d"):
        try:
            dt = datetime.strptime(s[:19], fmt).replace(tzinfo=timezone.utc)
            return int(dt.timestamp())
        except Exception:
            continue
    return None


def _atom_link(el) -> str:
    fallback = ""
    for child in list(el):
        if _local(child.tag) != "link":
            continue
        href = child.attrib.get("href") or ""
        if not href:
            continue
        rel = (child.attrib.get("rel") or "alternate").lower()
        typ = (child.attrib.get("type") or "").lower()
        if rel == "alternate" and (not typ or "html" in typ):
            return href.strip()
        if not fallback:
            fallback = href.strip()
    return fallback


def parse_feed(data: bytes, source: dict) -> list[dict]:
    """Parse RSS/Atom bytes into normalized items. Raises ValueError if not a feed."""
    raw = data
    if raw[:2] == b"\x1f\x8b":
        try:
            raw = gzip.decompress(raw)
        except Exception:
            pass
    text = raw.decode("utf-8", "replace")
    text = "".join(ch for ch in text if ch in "\t\n\r" or ord(ch) >= 32)
    start = text.find("<")
    if start > 0:
        text = text[start:]
    try:
        root = ET.fromstring(text.encode("utf-8"))
    except Exception as exc:
        raise ValueError("XML parse error: %s" % exc)
    rname = _local(root.tag)
    items = []
    if rname == "rss" or root.find(".//item") is not None:
        nodes = [x for x in root.iter() if _local(x.tag) == "item"]
    elif rname == "feed":
        nodes = [x for x in list(root) if _local(x.tag) == "entry"]
    else:
        nodes = [x for x in root.iter() if _local(x.tag) in ("item", "entry")]
        if not nodes:
            raise ValueError("not an RSS/Atom feed (root=%s)" % rname)
    cap = min(int(source.get("max_items") or 20), int(settings().get("per_feed_cap") or 24))
    for el in nodes[:cap]:
        if _local(el.tag) == "entry":
            title = _find_text(el, {"title"})
            link = _atom_link(el)
            if not link:
                link = _find_text(el, {"id"})
            summary = _find_text(el, {"summary", "content"})
            author = _find_text(el, {"author", "name", "creator"})
            date_raw = _find_text(el, {"published", "updated", "issued", "created", "date"})
        else:
            title = _find_text(el, {"title"})
            link = _find_text(el, {"link"}) or _find_text(el, {"guid"})
            summary = _find_text(el, {"description", "encoded", "summary", "content"})
            author = _find_text(el, {"author", "creator"})
            date_raw = _find_text(el, {"pubdate", "published", "updated", "date", "created"})
        title_c = clean_title(title)
        if not title_c:
            continue
        link = (link or "").strip()
        if link and not link.startswith(("http://", "https://")):
            link = ""
        link = canonical_link(link) if link else ""
        if not link:
            link = "urn:%s:%s" % (source["id"], clean_title(title_c)[:120])
        pub_ts = _parse_date(date_raw)
        if pub_ts is None:
            pub_ts = now_ts()
        # skip far-future timestamps (bad feeds)
        if pub_ts > now_ts() + 2 * 86400:
            pub_ts = now_ts()
        items.append({
            "title": title_c[:400],
            "link": link[:1200],
            "summary": clean_html(summary, 650),
            "author": clean_html(author, 120),
            "published_ts": int(pub_ts),
        })
    return items


def _fetch_bytes(url: str, prefer: str, timeout: float, proxy_url: str):
    """Try direct/proxy according to prefer, fall back to the other. Returns (bytes, mode)."""
    modes = ["proxy", "direct"] if prefer == "proxy" else ["direct", "proxy"]
    last = None
    for mode in modes:
        if mode == "proxy" and not proxy_url:
            continue
        handler = (urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url})
                   if mode == "proxy" else urllib.request.ProxyHandler({}))
        opener = urllib.request.build_opener(handler)
        req = urllib.request.Request(url, headers={
            "User-Agent": UA, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
            "Accept-Encoding": "gzip, deflate",
        })
        try:
            with opener.open(req, timeout=timeout) as r:
                chunks = []
                size = 0
                while True:
                    b = r.read(65536)
                    if not b:
                        break
                    size += len(b)
                    if size > 3_000_000:
                        break
                    chunks.append(b)
                data = b"".join(chunks)
                enc = (r.headers.get("Content-Encoding") or "").lower()
                if enc == "gzip" or data[:2] == b"\x1f\x8b":
                    try:
                        data = gzip.decompress(data)
                    except Exception:
                        pass
                elif enc == "deflate":
                    try:
                        data = zlib.decompress(data)
                    except Exception:
                        try:
                            data = zlib.decompress(data, -zlib.MAX_WBITS)
                        except Exception:
                            pass
                return data, mode
        except Exception as exc:  # noqa: BLE001
            last = exc
    raise last or RuntimeError("fetch failed")


def fetch_source(source: dict, cfg: dict | None = None) -> dict:
    cfg = cfg or settings()
    t0 = time.time()
    try:
        data, mode = _fetch_bytes(source["url"], (source.get("prefer") or "direct").lower(),
                                   float(cfg.get("fetch_timeout") or 12), cfg.get("proxy") or "")
        items = parse_feed(data, source)
        return {"id": source["id"], "name": source.get("name", source["id"]), "ok": True,
                "status": "ok", "count": len(items), "items": items, "mode": mode,
                "bytes": len(data), "elapsed": round(time.time() - t0, 2), "error": ""}
    except Exception as exc:  # noqa: BLE001
        return {"id": source["id"], "name": source.get("name", source["id"]), "ok": False,
                "status": "error", "count": 0, "items": [],
                "mode": "", "bytes": 0, "elapsed": round(time.time() - t0, 2),
                "error": "%s: %s" % (type(exc).__name__, str(exc)[:240])}


def _due_sources(conn, sources, force: bool) -> list[dict]:
    if force:
        return list(sources)
    rows = {r["id"]: r for r in conn.execute("SELECT id,last_fetch_at,last_status FROM sources").fetchall()}
    out = []
    now = now_ts()
    for s in sources:
        row = rows.get(s["id"])
        if not row or not row["last_fetch_at"]:
            out.append(s)
            continue
        try:
            last = datetime.fromisoformat(row["last_fetch_at"]).timestamp()
        except Exception:
            last = 0
        if now - last >= int(s.get("refresh_minutes") or 60) * 60:
            out.append(s)
    return out


def refresh_all(conn, sources=None, force: bool = True, logger=None) -> dict:
    """Fetch feeds concurrently, then write to sqlite in this thread. Non-reentrant."""
    log = logger.info if logger else (lambda *a, **k: None)
    if not _REFRESH_LOCK.acquire(blocking=False):
        return {"ok": False, "busy": True, "state": dict(_STATE)}
    try:
        cfg = settings()
        init_db(conn)
        if sources is None:
            from common import load_sources
            sources = load_sources()
        sync_sources(conn, sources)
        todo = _due_sources(conn, sources, force)
        _STATE.update({"running": True, "started_at": iso_now(), "finished_at": None,
                       "current": 0, "total": len(todo), "inserted": 0, "fetched": 0,
                       "ok_sources": 0, "failed_sources": 0, "results": [], "error": None})
        if not todo:
            _STATE.update({"running": False, "finished_at": iso_now()})
            return {"ok": True, "busy": False, "inserted": 0, "fetched": 0, "ok_sources": 0,
                    "failed_sources": 0, "skipped": len(sources), "results": []}
        workers = max(1, min(int(cfg.get("max_workers") or 8), 12, len(todo)))
        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            futs = {ex.submit(fetch_source, s, cfg): s for s in todo}
            for fut in concurrent.futures.as_completed(futs):
                s = futs[fut]
                try:
                    res = fut.result()
                except Exception as exc:  # noqa: BLE001
                    res = {"id": s["id"], "name": s.get("name", s["id"]), "ok": False,
                           "status": "error", "count": 0, "items": [], "elapsed": 0,
                           "error": "%s: %s" % (type(exc).__name__, str(exc)[:200])}
                inserted = 0
                if res["ok"]:
                    for it in res["items"]:
                        try:
                            if upsert_item(conn, s, it):
                                inserted += 1
                        except Exception as exc:  # noqa: BLE001
                            log("upsert %s failed: %s" % (s["id"], exc))
                    conn.commit()
                    total = conn.execute("SELECT COUNT(*) AS c FROM articles WHERE source_id=?",
                                         (s["id"],)).fetchone()["c"]
                    record_source(conn, s["id"], "ok", res["count"], "", res["elapsed"], total)
                    _STATE["ok_sources"] += 1
                else:
                    record_source(conn, s["id"], "error", 0, res.get("error", ""),
                                  res.get("elapsed", 0), 0)
                    _STATE["failed_sources"] += 1
                brief = {"id": s["id"], "name": res.get("name"), "ok": res["ok"],
                         "count": res["count"], "inserted": inserted, "mode": res.get("mode", ""),
                         "elapsed": res["elapsed"], "error": res.get("error", "")}
                results.append(brief)
                _STATE["results"].append(brief)
                _STATE["current"] += 1
                _STATE["inserted"] += inserted
                _STATE["fetched"] += res["count"]
                log("feed %-22s %s n=%d new=%d %.1fs %s" % (
                    s["id"], "OK" if res["ok"] else "ERR", res["count"], inserted,
                    res["elapsed"], res.get("error", "")[:100]))
        # prune very old items
        keep_days = int(cfg.get("keep_days") or 60)
        if keep_days > 0:
            conn.execute("DELETE FROM articles WHERE published_ts < ?", (now_ts() - keep_days * 86400,))
        summary = {"ok": True, "busy": False, "started_at": _STATE["started_at"],
                   "finished_at": iso_now(), "total_sources": len(todo),
                   "ok_sources": _STATE["ok_sources"], "failed_sources": _STATE["failed_sources"],
                   "fetched": _STATE["fetched"], "inserted": _STATE["inserted"],
                   "results": sorted(results, key=lambda x: x["id"])}
        kv_set(conn, "last_refresh", summary)
        conn.commit()
        _STATE["finished_at"] = summary["finished_at"]
        return summary
    except Exception as exc:  # noqa: BLE001
        _STATE["error"] = "%s: %s" % (type(exc).__name__, str(exc)[:200])
        _STATE["finished_at"] = iso_now()
        log("refresh_all failed: %s" % _STATE["error"])
        return {"ok": False, "error": _STATE["error"], "results": _STATE["results"]}
    finally:
        _STATE["running"] = False
        try:
            _REFRESH_LOCK.release()
        except RuntimeError:
            pass


def refresh_state() -> dict:
    return dict(_STATE)
