# -*- coding: utf-8 -*-
"""SQLite storage for frontier-radar (WAL, stdlib sqlite3)."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from common import db_path, iso_now, load_sources, now_ts, project_map, sha1, source_pace, ts_to_iso
from classify import match_projects

SCHEMA = """
CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL UNIQUE,
  source_id TEXT NOT NULL,
  source_name TEXT,
  source_group TEXT,
  title TEXT NOT NULL,
  title_zh TEXT,
  summary TEXT,
  summary_zh TEXT,
  link TEXT NOT NULL UNIQUE,
  author TEXT,
  lang TEXT,
  published_at TEXT,
  published_ts INTEGER NOT NULL,
  fetched_at TEXT,
  projects TEXT NOT NULL DEFAULT '[]',
  project_names TEXT NOT NULL DEFAULT '[]',
  category TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  score REAL NOT NULL DEFAULT 0,
  is_paper INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_articles_pub ON articles(published_ts DESC);
CREATE INDEX IF NOT EXISTS idx_articles_src ON articles(source_id);
CREATE INDEX IF NOT EXISTS idx_articles_cat ON articles(category);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT,
  url TEXT,
  group_name TEXT,
  lang TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_fetch_at TEXT,
  last_status TEXT,
  last_error TEXT,
  last_count INTEGER NOT NULL DEFAULT 0,
  total_count INTEGER NOT NULL DEFAULT 0,
  last_elapsed REAL NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS translations (
  cache_key TEXT PRIMARY KEY,
  source_text TEXT,
  target TEXT,
  translated TEXT,
  provider TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS backgrounds (
  cache_key TEXT PRIMARY KEY,
  body TEXT,
  provider TEXT,
  created_at TEXT
);
"""


def connect(path=None) -> sqlite3.Connection:
    p = Path(path) if path is not None else db_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(p), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA busy_timeout=30000")
    return conn


def init_db(conn) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def kv_get(conn, key: str, default=None):
    try:
        row = conn.execute("SELECT value FROM kv WHERE key=?", (key,)).fetchone()
        return json.loads(row["value"]) if row else default
    except Exception:
        return default


def kv_set(conn, key: str, value) -> None:
    conn.execute(
        "INSERT INTO kv(key,value,updated_at) VALUES(?,?,?) "
        "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
        (key, json.dumps(value, ensure_ascii=False), iso_now()),
    )
    conn.commit()


def sync_sources(conn, sources: list[dict]) -> None:
    for s in sources:
        row = conn.execute("SELECT id FROM sources WHERE id=?", (s["id"],)).fetchone()
        if row:
            conn.execute(
                "UPDATE sources SET name=?, url=?, group_name=?, lang=?, enabled=1, updated_at=? WHERE id=?",
                (s.get("name", s["id"]), s.get("url", ""), s.get("group", ""), s.get("lang", ""),
                 iso_now(), s["id"]),
            )
        else:
            conn.execute(
                "INSERT INTO sources(id,name,url,group_name,lang,enabled,updated_at) VALUES(?,?,?,?,?,1,?)",
                (s["id"], s.get("name", s["id"]), s.get("url", ""), s.get("group", ""),
                 s.get("lang", ""), iso_now()),
            )
    conn.commit()


def record_source(conn, sid: str, status: str, count: int = 0, error: str = "",
                  elapsed: float = 0.0, total: int = 0) -> None:
    conn.execute(
        "UPDATE sources SET last_fetch_at=?, last_status=?, last_error=?, last_count=?, "
        "total_count=?, last_elapsed=?, updated_at=? WHERE id=?",
        (iso_now(), status, (error or "")[:400], int(count), int(total), round(float(elapsed), 2),
         iso_now(), sid),
    )
    conn.commit()


def upsert_item(conn, source: dict, item: dict) -> bool:
    """Insert one normalized item (already deduped per source). Returns True if new."""
    link = item.get("link") or ""
    title = (item.get("title") or "").strip()
    if not link or not title:
        return False
    existing = conn.execute("SELECT id FROM articles WHERE link=?", (link,)).fetchone()
    if existing:
        return False
    summary = (item.get("summary") or "").strip()[:1000]
    cls = match_projects(title, summary, source)
    uid = sha1(source["id"] + "|" + link + "|" + title)
    ts = int(item.get("published_ts") or now_ts())
    pub_iso = ts_to_iso(ts)
    proj_ids = [p["id"] for p in cls["projects"]]
    proj_names = [p["name"] for p in cls["projects"]]
    is_paper = 1 if ("论文" in cls["tags"]) else 0
    try:
        conn.execute(
            "INSERT INTO articles(uid,source_id,source_name,source_group,title,summary,link,author,lang,"
            "published_at,published_ts,fetched_at,projects,project_names,category,tags,score,is_paper) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (uid, source["id"], source.get("name", source["id"]), source.get("group", ""),
             title[:500], summary, link, (item.get("author") or "")[:200],
             item.get("lang") or source.get("lang") or "en", pub_iso, ts, iso_now(),
             json.dumps(proj_ids, ensure_ascii=False), json.dumps(proj_names, ensure_ascii=False),
             cls["category"], json.dumps(cls["tags"], ensure_ascii=False), float(cls["score"]), is_paper),
        )
        return True
    except sqlite3.IntegrityError:
        return False


def _row_public(row, pmap=None) -> dict:
    d = dict(row)
    for k in ("projects", "project_names", "tags"):
        try:
            d[k] = json.loads(d.get(k) or "[]")
        except Exception:
            d[k] = []
    if pmap:
        d["projects_detail"] = [{"id": pid, "name": pmap.get(pid, {}).get("name", pid),
                                 "category": pmap.get(pid, {}).get("category", "")}
                                for pid in d["projects"]]
    else:
        d["projects_detail"] = [{"id": pid, "name": pid, "category": ""} for pid in d["projects"]]
    d.pop("project_names", None)
    return d


def query_articles(conn, *, project: str = "", category: str = "", group: str = "",
                   pace: str = "", tag: str = "", q: str = "", days: float = 7, limit: int = 60, offset: int = 0,
                   sort: str = "new", matched_only: bool = False) -> dict:
    limit = max(1, min(int(limit or 60), 200))
    offset = max(0, int(offset or 0))
    where = ["1=1"]
    args = []
    if days and float(days) > 0:
        cutoff = now_ts() - int(float(days) * 86400)
        where.append("published_ts >= ?")
        args.append(cutoff)
    if project:
        where.append("projects LIKE ?")
        args.append('%"' + project.replace('"', '') + '"%')
    if category:
        where.append("category = ?")
        args.append(category)
    if group:
        where.append("source_group = ?")
        args.append(group)
    if pace in ("fast", "slow"):
        ids = [s["id"] for s in load_sources() if source_pace(s) == pace]
        if ids:
            where.append("source_id IN (%s)" % ",".join("?" for _ in ids))
            args.extend(ids)
        else:
            where.append("1=0")
    if tag:
        where.append("tags LIKE ?")
        args.append('%"' + tag.replace('"', "") + '"%')
    if matched_only:
        where.append("projects != '[]'")
    if q:
        like = "%" + q.strip()[:120] + "%"
        where.append("(title LIKE ? OR summary LIKE ? OR COALESCE(title_zh,'') LIKE ? "
                     "OR COALESCE(summary_zh,'') LIKE ? OR tags LIKE ? OR project_names LIKE ?)")
        args += [like, like, like, like, like, like]
    w = " AND ".join(where)
    total = conn.execute("SELECT COUNT(*) AS c FROM articles WHERE " + w, args).fetchone()["c"]
    order = "published_ts DESC, id DESC"
    if sort == "frontier":
        order = "score DESC, published_ts DESC, id DESC"
    elif sort == "old":
        order = "published_ts ASC, id ASC"
    rows = conn.execute(
        "SELECT id,uid,source_id,source_name,source_group,title,title_zh,summary,summary_zh,link,"
        "author,lang,published_at,published_ts,projects,project_names,category,tags,score,is_paper "
        "FROM articles WHERE " + w + " ORDER BY " + order + " LIMIT ? OFFSET ?",
        args + [limit, offset],
    ).fetchall()
    pmap = project_map()
    return {"total": total, "limit": limit, "offset": offset,
            "items": [_row_public(r, pmap) for r in rows]}


def get_article(conn, aid: int):
    row = conn.execute("SELECT * FROM articles WHERE id=?", (int(aid),)).fetchone()
    if not row:
        return None
    return _row_public(row, project_map())


def meta(conn) -> dict:
    projects = list(project_map().values())
    total = conn.execute("SELECT COUNT(*) AS c FROM articles").fetchone()["c"]
    now = now_ts()
    counts = {}
    for days in (1, 3, 7, 30):
        cutoff = now - days * 86400
        rows = conn.execute("SELECT projects FROM articles WHERE published_ts >= ?", (cutoff,)).fetchall()
        per = {}
        for r in rows:
            try:
                ids = json.loads(r["projects"] or "[]")
            except Exception:
                ids = []
            for pid in ids:
                per[pid] = per.get(pid, 0) + 1
        counts[str(days)] = {"total": len(rows), "projects": per}
    cats = [r["category"] for r in conn.execute(
        "SELECT DISTINCT category FROM articles WHERE category IS NOT NULL AND category != ''").fetchall()]
    cat_order = ["机器学习", "物理", "数学", "科学媒体",
                 "AI 视频与图像", "AI 模型与 Agent", "音频与阅读", "阅读与出版", "知识管理与内容工具",
                 "跑团与桌面创作", "ACG 与游戏", "情报聚合与数据", "本地基础设施与工具", "综合前沿"]
    cats = sorted([c for c in set(cats) if c], key=lambda c: (cat_order.index(c) if c in cat_order else 99, c))
    groups = [r["source_group"] for r in conn.execute(
        "SELECT DISTINCT source_group FROM articles WHERE source_group IS NOT NULL AND source_group != ''").fetchall()]
    out_projects = []
    for p in projects:
        x = {k: p.get(k) for k in ("id", "name", "category", "status", "desc", "endpoint")}
        x["count_7d"] = counts["7"]["projects"].get(p["id"], 0)
        x["count_30d"] = counts["30"]["projects"].get(p["id"], 0)
        out_projects.append(x)
    return {
        "site": "frontier-radar",
        "projects": out_projects,
        "categories": cats,
        "source_groups": sorted(set(groups)),
        "total": total,
        "window_counts": counts,
        "last_refresh": kv_get(conn, "last_refresh", None),
    }


def sources_health(conn) -> list[dict]:
    return [dict(r) for r in conn.execute(
        "SELECT id,name,url,group_name,lang,last_fetch_at,last_status,last_error,last_count,"
        "total_count,last_elapsed FROM sources ORDER BY group_name, id").fetchall()]


def briefing(conn, days: float = 3) -> dict:
    cutoff = now_ts() - int(float(days) * 86400)
    rows = conn.execute(
        "SELECT id,source_id,source_name,source_group,title,title_zh,summary,summary_zh,link,author,"
        "published_at,published_ts,projects,project_names,category,tags,score,is_paper "
        "FROM articles WHERE published_ts >= ? ORDER BY score DESC, published_ts DESC", (cutoff,)).fetchall()
    pmap = project_map()
    items = [_row_public(r, pmap) for r in rows]
    by_cat = {}
    for it in items:
        by_cat.setdefault(it.get("category") or "综合前沿", []).append(it)
    cat_order = ["机器学习", "物理", "数学", "科学媒体",
                 "AI 视频与图像", "AI 模型与 Agent", "音频与阅读", "阅读与出版", "知识管理与内容工具",
                 "跑团与桌面创作", "ACG 与游戏", "情报聚合与数据", "本地基础设施与工具", "综合前沿"]
    cats = sorted(by_cat, key=lambda c: (cat_order.index(c) if c in cat_order else 99, c))
    groups = []
    for c in cats:
        arr = by_cat[c]
        top = sorted(arr, key=lambda x: (-(x.get("score") or 0), -(x.get("published_ts") or 0)))[:5]
        groups.append({"category": c, "count": len(arr), "items": top})
    # project top counts
    pc = {}
    for it in items:
        for pid in it.get("projects") or []:
            pc[pid] = pc.get(pid, 0) + 1
    top_projects = [{"id": pid, "name": pmap.get(pid, {}).get("name", pid), "count": cnt}
                    for pid, cnt in sorted(pc.items(), key=lambda kv: -kv[1])[:8]]
    return {"window_days": days, "generated_at": iso_now(), "total": len(items),
            "matched": sum(1 for x in items if x.get("projects")),
            "top_projects": top_projects, "groups": groups}
