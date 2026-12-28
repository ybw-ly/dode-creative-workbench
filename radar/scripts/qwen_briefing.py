# -*- coding: utf-8 -*-
"""Qwen 可落地简报 CLI：二次整理（分桶）+ 本机 Qwen 写简报。
用法：
  python -I -X utf8 scripts\\qwen_briefing.py --hours 24           # 生成并入库
  python -I -X utf8 scripts\\qwen_briefing.py --hours 24 --dry     # 只做二次整理，不调模型
"""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

import common  # noqa: E402
import db  # noqa: E402
import qbrief  # noqa: E402


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--hours", type=float, default=24)
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()
    conn = db.connect()
    db.init_db(conn)
    res = qbrief.run(conn, hours=args.hours, dry=args.dry)
    if args.dry:
        print("count", res.get("count"), "buckets", res.get("buckets"))
        print(res.get("material", ""))
        return 0
    if res.get("ok"):
        print("OK date=%s count=%s model=%s path=%s" % (res.get("date"), res.get("count"), res.get("model"), res.get("path")))
        print(res.get("markdown", "")[:600])
        return 0
    print("FAIL:", res.get("error"))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
