# -*- coding: utf-8 -*-
"""Run one frontier-radar feed collection cycle (used before first start / manual refresh).

Usage: python -I -X utf8 scripts\\run_once.py [--due] [--limit N]
"""
import argparse
import json
import logging
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

import common  # noqa: E402
import db  # noqa: E402
import ingest  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--due", action="store_true", help="only fetch sources whose refresh interval is due")
    ap.add_argument("--limit", type=int, default=0, help="limit number of sources (debug)")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    common.DATA_DIR.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s",
                        handlers=[logging.StreamHandler(sys.stdout),
                                  logging.FileHandler(common.DATA_DIR / "refresh.log", encoding="utf-8")])
    log = logging.getLogger("frontier-radar")
    conn = db.connect()
    try:
        db.init_db(conn)
        sources = common.load_sources()
        if a.limit > 0:
            sources = sources[:a.limit]
        summary = ingest.refresh_all(conn, sources=sources, force=not a.due, logger=log)
    finally:
        conn.close()
    print(json.dumps({k: v for k, v in summary.items() if k != "results"}, ensure_ascii=False))
    if summary.get("results"):
        ok = [r for r in summary["results"] if r.get("ok")]
        bad = [r for r in summary["results"] if not r.get("ok")]
        print("OK sources: %d, failed: %d" % (len(ok), len(bad)))
        for r in bad:
            print("  FAIL %-24s %s" % (r.get("id"), (r.get("error") or "")[:160]))
    return 0 if summary.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
