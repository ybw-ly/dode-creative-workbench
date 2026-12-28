"""Rehearse a replacement with synthetic records and an ephemeral inbox."""
import tempfile
import uuid
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import intake


def main():
    with tempfile.TemporaryDirectory() as folder:
        intake.FILE = Path(folder) / "demo.sqlite"
        stock = {"sliding-door": ({"name": "推拉门"},)}
        request = dict(action="create", id=str(uuid.uuid4()), project="demo",
                       target="入口", asset="frame", version="v1", term="舱门", stamp="demo")
        gap = intake.change(request, stock)
        duplicate = intake.change(dict(request, id=str(uuid.uuid4())), stock)
        assert duplicate["id"] == gap["id"]
        for action, fields in [
            ("offer", {"key": "sliding-door"}),
            ("reject", {"note": "宽度待核"}),
            ("offer", {"key": "sliding-door"}),
            ("resolve", {"asset": "sliding-door", "version": "v2"}),
            ("reopen", {"note": "需要新增开合测试"}),
        ]:
            gap = intake.change(dict(action=action, id=gap["id"], rev=gap["rev"], **fields), stock)
            print(action, gap["status"])
        assert gap["status"] == "待查" and not gap["candidate"]
        assert len(intake.listing()) == 1 and len(gap["history"]) == 6


if __name__ == "__main__":
    main()
