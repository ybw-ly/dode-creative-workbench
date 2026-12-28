# -*- coding: utf-8 -*-
"""Offline unit tests for frontier-radar (no network). Run: python -I -X utf8 tests/test_core.py"""
import gzip
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))
import classify  # noqa: E402
import common  # noqa: E402
import db  # noqa: E402
import ingest  # noqa: E402

RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel><title>Test Feed</title>
<item><title>ComfyUI v1.2 release adds LoRA speed-up</title>
<link>https://example.com/comfy?utm_source=x</link>
<description><![CDATA[<p>New <b>workflow</b> update for MiniMax H3 video generation.</p>]]></description>
<pubDate>Mon, 22 Dec 2026 01:00:00 GMT</pubDate></item>
<item><title>Qwen4 Basalt local LLM update</title><link>https://example.com/qwen</link>
<description>Open-source local model release</description><pubDate>Sun, 21 Dec 2026 10:00:00 +0800</pubDate></item>
<item><title></title><link>https://example.com/empty</link></item>
</channel></rss>"""

ATOM = """<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<title>Atom Test</title>
<entry><title>Blender 5.2 release notes</title>
<link rel="alternate" type="text/html" href="https://example.org/blender"/>
<summary>3D rendering improvements</summary>
<published>2026-12-22T02:00:00Z</published>
<author><name>Blender</name></author></entry>
</feed>"""


class CoreTests(unittest.TestCase):
    def test_registry(self):
        ps = common.load_projects()
        self.assertGreaterEqual(len(ps), 7)
        ids = [p["id"] for p in ps]
        self.assertEqual(len(ids), len(set(ids)))
        for p in ps:
            self.assertTrue(p["name"] and p["category"] and p["keywords"], p["id"])
            self.assertIn(p["category"], ["AI 视频与图像", "音频与阅读", "知识管理与内容工具",
                                          "跑团与桌面创作", "情报聚合与数据", "本地基础设施与工具"])
        ss = common.load_sources()
        self.assertGreaterEqual(len(ss), 40)
        self.assertEqual(len([s["id"] for s in ss]), len(set(s["id"] for s in ss)))
        for s in ss:
            self.assertTrue(s["url"].startswith(("http://", "https://")), s["id"])
            self.assertGreaterEqual(int(s.get("max_items", 0)), 1)

    def test_parse_rss(self):
        src = {"id": "t", "max_items": 20}
        items = ingest.parse_feed(RSS.encode("utf-8"), src)
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["title"], "ComfyUI v1.2 release adds LoRA speed-up")
        self.assertEqual(items[0]["link"], "https://example.com/comfy")  # utm stripped
        self.assertIn("workflow", items[0]["summary"])
        self.assertEqual(items[0]["published_ts"], 1797901200)
        self.assertEqual(items[1]["link"], "https://example.com/qwen")

    def test_parse_atom_gzip(self):
        src = {"id": "a", "max_items": 5}
        items = ingest.parse_feed(gzip.compress(ATOM.encode("utf-8")), src)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "Blender 5.2 release notes")
        self.assertEqual(items[0]["link"], "https://example.org/blender")
        self.assertEqual(items[0]["author"], "Blender")
        self.assertEqual(items[0]["published_ts"], 1797904800)

    def test_parse_bad(self):
        with self.assertRaises(ValueError):
            ingest.parse_feed(b"<html><body>not a feed</body></html>", {"id": "x", "max_items": 5})

    def test_classify(self):
        r = classify.match_projects("ComfyUI v1.2 release adds LoRA speed-up",
                                    "MiniMax H3 video generation workflow", {"id": "comfyui-rel", "group": "视频与图像生成", "url": "https://github.com/comfyanonymous/ComfyUI/releases.atom"})
        ids = [p["id"] for p in r["projects"]]
        self.assertIn("demo-0", ids)
        self.assertIn("demo-1", ids)
        self.assertEqual(r["category"], "AI 视频与图像")
        self.assertIn("前沿", r["tags"])
        r2 = classify.match_projects("Qwen4 Basalt local LLM update", "", {"id": "hf-blog", "group": "AI 模型与 Agent"})
        self.assertIn("demo-2", [p["id"] for p in r2["projects"]])
        r3 = classify.match_projects("TTRPG module released on Foundry VTT and DriveThruRPG",
                                     "D&D tabletop RPG adventure", {"id": "ttgn-rpg", "group": "跑团与 3D"})
        self.assertIn("demo-3", [p["id"] for p in r3["projects"]])
        self.assertIn("demo-4", [p["id"] for p in r3["projects"]])
        r4 = classify.match_projects("Totally unrelated poetry contest", "nothing here", {"id": "x", "group": "阅读与出版"})
        self.assertEqual(r4["projects"], [])
        self.assertEqual(r4["category"], "阅读与出版")

    def test_frontier(self):
        self.assertTrue(common.frontier_tag("New release v2.0 with open-source speedup"))
        self.assertTrue(common.frontier_tag("开源 新模型 发布 实测"))
        self.assertFalse(common.frontier_tag("A quiet afternoon"))

    def test_db_flow(self):
        tmp = tempfile.TemporaryDirectory()
        try:
            conn = db.connect(Path(tmp.name) / "t.db")
            db.init_db(conn)
            sources = [
                {"id": "comfyui-rel", "name": "ComfyUI Releases", "url": "https://x/1", "group": "视频与图像生成", "lang": "en"},
                {"id": "ttgn-rpg", "name": "TGN RPG", "url": "https://x/2", "group": "跑团与 3D", "lang": "en"},
            ]
            db.sync_sources(conn, sources)
            items = ingest.parse_feed(RSS.encode("utf-8"), {"id": "comfyui-rel", "max_items": 10})
            n1 = sum(1 for it in items if db.upsert_item(conn, sources[0], it))
            n2 = sum(1 for it in items if db.upsert_item(conn, sources[0], it))
            conn.commit()
            self.assertEqual(n1, 2)
            self.assertEqual(n2, 0)
            db.record_source(conn, "comfyui-rel", "ok", 2, "", 0.5, 2)
            atom_items = ingest.parse_feed(ATOM.encode("utf-8"), {"id": "ttgn-rpg", "max_items": 10})
            rpg = {"title": "D&D module released on Foundry VTT", "link": "https://example.org/rpg",
                   "summary": "TTRPG adventure for tabletop RPG players", "published_ts": 1797904800}
            self.assertTrue(db.upsert_item(conn, sources[1], rpg))
            conn.commit()
            q = db.query_articles(conn, days=0, limit=50)
            self.assertEqual(q["total"], 3)
            q2 = db.query_articles(conn, project="demo-0", days=0, limit=50)
            self.assertGreaterEqual(q2["total"], 1)
            q3 = db.query_articles(conn, q="Foundry", days=0, limit=50)
            self.assertEqual(q3["total"], 1)
            q4 = db.query_articles(conn, category="跑团与桌面创作", days=0, limit=50)
            self.assertEqual(q4["total"], 1)
            b = db.briefing(conn, days=3650)
            self.assertEqual(b["total"], 3)
            m = db.meta(conn)
            self.assertEqual(m["total"], 3)
            self.assertTrue(m["projects"])
            sh = db.sources_health(conn)
            self.assertEqual(len(sh), 2)
            self.assertEqual(sh[0]["last_status"], "ok")
            conn.close()
        finally:
            tmp.cleanup()


if __name__ == "__main__":
    unittest.main(verbosity=2)
