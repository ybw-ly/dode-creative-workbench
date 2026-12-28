# -*- coding: utf-8 -*-
"""Probe all configured sources without writing to the DB; writes docs/probe_sources.json."""
import concurrent.futures
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))
import common  # noqa: E402
import ingest  # noqa: E402


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    cfg = common.settings()
    sources = common.load_sources()
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=int(cfg.get("max_workers") or 8)) as ex:
        futs = {ex.submit(ingest.fetch_source, s, cfg): s for s in sources}
        res = [f.result() for f in futs]
    out = []
    for r in sorted(res, key=lambda x: (not x["ok"], x["id"])):
        item = {k: r.get(k) for k in ("id", "name", "ok", "mode", "count", "elapsed", "error")}
        out.append(item)
        print("%-4s %-24s %-6s n=%-3d %5.1fs %s" % (
            "OK" if r["ok"] else "FAIL", r["id"], r.get("mode", ""), r.get("count", 0),
            r.get("elapsed", 0), (r.get("error") or "")[:110]))
    ok = sum(1 for r in out if r["ok"])
    doc = {"generated_at": common.iso_now(), "elapsed": round(time.time() - t0, 1),
           "total": len(out), "ok": ok, "failed": len(out) - ok, "results": out}
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs" / "probe_sources.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    print("TOTAL %d OK %d FAIL %d elapsed %.1fs" % (len(out), ok, len(out) - ok, time.time() - t0))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
