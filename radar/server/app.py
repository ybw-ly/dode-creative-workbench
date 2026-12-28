# -*- coding: utf-8 -*-
"""frontier-radar · 项目前沿雷达（stdlib only: one Python process + SQLite + static frontend + local Ollama）."""
from __future__ import annotations

import json
import os
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import classify  # noqa: E402
import db as db_mod  # noqa: E402
import ingest  # noqa: E402
import ollama_bg  # noqa: E402
import qbrief as qbrief_mod  # noqa: E402
import translate as translate_mod  # noqa: E402
from common import WEB_DIR, iso_now, load_projects, load_sources, settings, setup_logging, source_pace  # noqa: E402

LOG = setup_logging()
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/briefing.html": ("briefing.html", "text/html; charset=utf-8"),
    "/sources.html": ("sources.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "application/javascript; charset=utf-8"),
    "/briefing.js": ("briefing.js", "application/javascript; charset=utf-8"),
    "/sources.js": ("sources.js", "application/javascript; charset=utf-8"),
    "/common.js": ("common.js", "application/javascript; charset=utf-8"),
    "/share-card.js": ("share-card.js", "application/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/favicon.svg": ("favicon.svg", "image/svg+xml"),
}

_REFRESH_THREAD = None
_THREAD_LOCK = threading.Lock()


def _start_refresh(force: bool = True) -> bool:
    global _REFRESH_THREAD
    with _THREAD_LOCK:
        if ingest.refresh_state().get("running"):
            return False
        t = threading.Thread(target=_refresh_worker, args=(force,), daemon=True, name="frontier-refresh")
        _REFRESH_THREAD = t
        t.start()
        return True


def _refresh_worker(force: bool):
    conn = None
    try:
        conn = db_mod.connect()
        db_mod.init_db(conn)
        ingest.refresh_all(conn, force=force, logger=LOG)
    except Exception as exc:  # noqa: BLE001
        LOG.info("refresh worker error: %s" % exc)
    finally:
        try:
            if conn is not None:
                conn.close()
        except Exception:
            pass


def _scheduler_loop():
    while True:
        try:
            cfg = settings()
            if cfg.get("auto_refresh", True):
                conn = db_mod.connect()
                try:
                    last = db_mod.kv_get(conn, "last_refresh", None) or {}
                finally:
                    conn.close()
                due = True
                if last and last.get("finished_at"):
                    try:
                        from datetime import datetime
                        ts = datetime.fromisoformat(last["finished_at"]).timestamp()
                        due = (time.time() - ts) >= int(cfg.get("refresh_minutes") or 60) * 60
                    except Exception:
                        due = True
                if due and not ingest.refresh_state().get("running"):
                    _start_refresh(force=False)
                try:
                    _maybe_qbrief()
                except Exception as exc:  # noqa: BLE001
                    LOG.info("qbrief check error: %s" % exc)
        except Exception as exc:  # noqa: BLE001
            LOG.info("scheduler error: %s" % exc)
        time.sleep(60)


_QBRIEF_THREAD = None
_QBRIEF_LOCK = threading.Lock()


def _start_qbrief(force: bool = False) -> bool:
    global _QBRIEF_THREAD
    with _QBRIEF_LOCK:
        if _QBRIEF_THREAD is not None and _QBRIEF_THREAD.is_alive():
            return False
        t = threading.Thread(target=_qbrief_worker, args=(force,), daemon=True, name="frontier-qbrief")
        _QBRIEF_THREAD = t
        t.start()
        return True


def _qbrief_worker(force: bool = False):
    conn = None
    try:
        conn = db_mod.connect()
        db_mod.init_db(conn)
        res = qbrief_mod.run(conn, hours=float(settings().get("qbrief_hours") or 24), force=force)
        LOG.info("qbrief ok=%s count=%s err=%s" % (res.get("ok"), res.get("count"), res.get("error", "")))
    except Exception as exc:  # noqa: BLE001
        LOG.info("qbrief worker error: %s" % exc)
    finally:
        try:
            if conn is not None:
                conn.close()
        except Exception:
            pass


def _maybe_qbrief():
    """每天 qbrief_hour 点后生成一次；当天已成功则跳过；失败 30 分钟内不重试。"""
    cfg = settings()
    if not cfg.get("qbrief_enabled", True):
        return
    from datetime import datetime
    from common import TZ
    now = datetime.now(TZ)
    if now.hour < int(cfg.get("qbrief_hour") or 8):
        return
    conn = db_mod.connect()
    try:
        db_mod.init_db(conn)
        latest = db_mod.kv_get(conn, "qbrief_latest", None) or {}
        if isinstance(latest, dict) and latest.get("ok") and latest.get("date") == now.strftime("%Y-%m-%d"):
            return
        att = db_mod.kv_get(conn, "qbrief_last_attempt", None) or {}
        if isinstance(att, dict) and att.get("ts") and (time.time() - float(att["ts"])) < 1800:
            return
        db_mod.kv_set(conn, "qbrief_last_attempt", {"at": iso_now(), "ts": time.time(), "ok": False, "error": "attempt"})
    finally:
        conn.close()
    _start_qbrief(force=False)


def _is_admin_request(handler) -> bool:
    """Direct local calls are allowed; proxied calls need gateway X-Forwarded-Admin=1."""
    xff = handler.headers.get("X-Forwarded-For")
    if not xff:
        return True
    return (handler.headers.get("X-Forwarded-Admin") or "").strip() == "1"


class Handler(BaseHTTPRequestHandler):
    server_version = "FrontierRadar/1.0"

    def log_message(self, fmt, *args):
        pass

    def _send(self, code: int, body: bytes, ctype: str, extra: dict | None = None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _json(self, obj, code: int = 200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send(code, body, "application/json; charset=utf-8", {"Cache-Control": "no-store"})

    def _html(self, text: str, code: int = 200):
        self._send(code, text.encode("utf-8"), "text/html; charset=utf-8")

    def _body(self) -> dict:
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n <= 0 or n > 2_000_000:
            return {}
        raw = self.rfile.read(n)
        try:
            obj = json.loads(raw.decode("utf-8", "replace") or "{}")
            return obj if isinstance(obj, dict) else {}
        except Exception:
            return {}

    def _static(self, path: str):
        spec = STATIC.get(path)
        if not spec:
            return False
        name, ctype = spec
        fp = (WEB_DIR / name).resolve()
        try:
            root = WEB_DIR.resolve()
            if not str(fp).startswith(str(root)) or not fp.is_file():
                self._send(404, b"not found", "text/plain; charset=utf-8")
                return True
            body = fp.read_bytes()
            if name=='index.html' and os.getenv('BASE_PORT') and os.getenv('RADAR_PORT'):
                links = ''.join(f'<a href="http://127.0.0.1:{int(os.environ[key])}/{suffix}" target="_blank" rel="noopener">{label}</a>'
                                for key,suffix,label in [('RADAR_PORT','','场景收件箱'),('BASE_PORT','#inbox','底座回件')])
                body=body.replace(b'</nav>',links.encode()+b'</nav>',1)
        except OSError:
            self._send(404, b"not found", "text/plain; charset=utf-8")
            return True
        cache = "no-store" if name.endswith(".html") else "public, max-age=120"
        self._send(200, body, ctype, {"Cache-Control": cache})
        return True

    def do_GET(self):
        try:
            self._handle_get()
        except Exception as exc:  # noqa: BLE001
            LOG.info("GET error %s: %s" % (self.path, exc))
            try:
                self._json({"ok": False, "error": "internal error: %s" % type(exc).__name__}, 500)
            except Exception:
                pass

    def _handle_get(self):
        u = urllib.parse.urlsplit(self.path)
        p = u.path or "/"
        q = urllib.parse.parse_qs(u.query)
        if p in STATIC:
            return self._static(p)
        if p.startswith("/api/"):
            return self._api_get(p, q)
        return self._json({"ok": False, "error": "not found"}, 404)

    def _api_get(self, p: str, q: dict):
        cfg = settings()
        if p == "/api/health":
            conn = db_mod.connect()
            try:
                db_mod.init_db(conn)
                ac = conn.execute("SELECT COUNT(*) AS c FROM articles").fetchone()["c"]
                sc = conn.execute("SELECT COUNT(*) AS c FROM sources WHERE last_status='ok'").fetchone()["c"]
                lr = db_mod.kv_get(conn, "last_refresh", None) or {}
            finally:
                conn.close()
            return self._json({
                "ok": True, "service": "frontier-radar", "site": cfg.get("site_name"),
                "version": cfg.get("version"), "port": cfg.get("port"),
                "project_count": len(load_projects()), "source_count": len(load_sources()),
                "article_count": ac, "sources_ok": sc,
                "updating": bool(ingest.refresh_state().get("running")),
                "last_refresh": (lr.get("finished_at") or ingest.refresh_state().get("finished_at") or None),
                "time": iso_now(),
            })
        conn = db_mod.connect()
        try:
            db_mod.init_db(conn)
            if p == "/api/meta":
                m = db_mod.meta(conn)
                m.update({"site_name": cfg.get("site_name"), "site_subtitle": cfg.get("site_subtitle"),
                          "version": cfg.get("version"), "updating": bool(ingest.refresh_state().get("running")),
                          "refresh_state": {"running": ingest.refresh_state().get("running"),
                                            "current": ingest.refresh_state().get("current"),
                                            "total": ingest.refresh_state().get("total")}})
                return self._json(m)
            if p == "/api/projects":
                return self._json({"projects": load_projects(), "total": len(load_projects())})
            if p == "/api/articles":
                def q1(k, d=""):
                    return (q.get(k) or [d])[0]
                try:
                    days_s = q1("days", "7")
                    days = 0.0 if days_s in ("all", "0", "") else float(days_s)
                except ValueError:
                    days = 7.0
                try:
                    limit = int(q1("limit", "60"))
                    offset = int(q1("offset", "0"))
                except ValueError:
                    limit, offset = 60, 0
                res = db_mod.query_articles(
                    conn, project=q1("project"), category=q1("category"), group=q1("group"),
                    pace=q1("pace"), tag=q1("tag"), q=q1("q"), days=days, limit=limit, offset=offset,
                    sort=q1("sort", "new"), matched_only=q1("matched") in ("1", "true"),
                )
                return self._json(res)
            if p == "/api/article":
                try:
                    aid = int((q.get("id") or ["0"])[0])
                except ValueError:
                    aid = 0
                art = db_mod.get_article(conn, aid)
                if not art:
                    return self._json({"ok": False, "error": "not found"}, 404)
                return self._json({"ok": True, "article": art})
            if p == "/api/briefing":
                try:
                    days = float((q.get("days") or ["3"])[0])
                except ValueError:
                    days = 3.0
                return self._json(db_mod.briefing(conn, days))
            if p == "/api/sources":
                srcs = load_sources()
                by_id = {s["id"]: s for s in srcs}
                rows = db_mod.sources_health(conn)
                for r in rows:
                    s = by_id.get(r["id"]) or {}
                    r["pace"] = source_pace(s)
                    r["refresh_minutes"] = int(s.get("refresh_minutes") or 60)
                return self._json({"sources": rows, "total": len(srcs)})
            if p == "/api/refresh/status":
                st = ingest.refresh_state()
                return self._json({"ok": True, "state": st, "last_refresh": db_mod.kv_get(conn, "last_refresh", None)})
            if p == "/api/translate":
                text = (q.get("text") or [""])[0]
                target = (q.get("target") or ["zh-CN"])[0]
                return self._json(translate_mod.translate_text(conn, text, target))
            if p == "/api/background":
                try:
                    aid = int((q.get("id") or ["0"])[0])
                except ValueError:
                    aid = 0
                return self._background(conn, aid)
            if p == "/api/qbrief":
                return self._json(qbrief_mod.load_latest(conn))
            if p == "/api/qbrief/status":
                return self._json({"ok": True, "running": bool(_QBRIEF_THREAD and _QBRIEF_THREAD.is_alive()),
                                   "last_attempt": db_mod.kv_get(conn, "qbrief_last_attempt", None)})
            return self._json({"ok": False, "error": "not found"}, 404)
        finally:
            conn.close()

    def _background(self, conn, aid: int):
        art = db_mod.get_article(conn, aid)
        if not art:
            return self._json({"ok": False, "error": "not found"}, 404)
        names = ", ".join(x.get("name", "") for x in art.get("projects_detail") or []) or "未匹配到具体项目"
        material = (
            "标题：%s\n来源：%s（%s）\n时间：%s\n关联项目：%s\n分类：%s\n标签：%s\n摘要：%s"
            % (art.get("title"), art.get("source_name"), art.get("source_group"), art.get("published_at"),
               names, art.get("category"), "、".join(art.get("tags") or []),
               art.get("summary") or "（无摘要）")
        )
        res = ollama_bg.background_for(conn, "frontier:%s" % art.get("uid"), material, kind="项目前沿情报")
        res["id"] = aid
        return self._json(res)

    def do_POST(self):
        try:
            self._handle_post()
        except Exception as exc:  # noqa: BLE001
            LOG.info("POST error %s: %s" % (self.path, exc))
            try:
                self._json({"ok": False, "error": "internal error: %s" % type(exc).__name__}, 500)
            except Exception:
                pass

    def _handle_post(self):
        u = urllib.parse.urlsplit(self.path)
        p = u.path or "/"
        q = urllib.parse.parse_qs(u.query)
        body = self._body()
        if p == "/api/refresh":
            if not _is_admin_request(self):
                return self._json({"ok": False, "error": "仅管理员可触发刷新"}, 403)
            started = _start_refresh(force=True)
            return self._json({"ok": True, "started": started, "state": ingest.refresh_state()})
        if p == "/api/qbrief":
            if not _is_admin_request(self):
                return self._json({"ok": False, "error": "仅管理员可触发"}, 403)
            return self._json({"ok": True, "started": _start_qbrief(force=True)})
        if p == "/api/translate":
            text = str(body.get("text") or "")
            target = str(body.get("target") or "zh-CN")
            conn = db_mod.connect()
            try:
                db_mod.init_db(conn)
                return self._json(translate_mod.translate_text(conn, text, target))
            finally:
                conn.close()
        if p == "/api/background":
            try:
                aid = int(body.get("id") or (q.get("id") or ["0"])[0])
            except ValueError:
                aid = 0
            conn = db_mod.connect()
            try:
                db_mod.init_db(conn)
                return self._background(conn, aid)
            finally:
                conn.close()
        return self._json({"ok": False, "error": "not found"}, 404)


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    cfg = settings()
    port = int(os.environ.get("FRONTIER_PORT") or cfg.get("port") or 8797)
    host = os.environ.get("FRONTIER_HOST") or cfg.get("host") or "127.0.0.1"
    conn = db_mod.connect()
    db_mod.init_db(conn)
    db_mod.sync_sources(conn, load_sources())
    conn.close()
    t = threading.Thread(target=_scheduler_loop, daemon=True, name="frontier-scheduler")
    t.start()
    srv = ThreadingHTTPServer((host, port), Handler)
    LOG.info("frontier-radar v%s listening http://%s:%d/ (projects=%d sources=%d)" % (
        cfg.get("version"), host, port, len(load_projects()), len(load_sources())))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
