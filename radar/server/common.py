# -*- coding: utf-8 -*-
"""Shared paths/config/helpers for frontier-radar (stdlib only)."""
from __future__ import annotations

import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_DIR = ROOT / "config"
DATA_DIR = ROOT / "data"
WEB_DIR = ROOT / "web"
SETTINGS_FILE = CONFIG_DIR / "settings.json"
PROJECTS_FILE = CONFIG_DIR / "projects.json"
SOURCES_FILE = CONFIG_DIR / "sources.json"

TZ = timezone(timedelta(hours=8))
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0 Safari/537.36")

_FRONT_RE = re.compile(
    r"\b(new|launch(?:es|ed)?|release[sd]?|update[sd]?|open[- ]sourc(?:e|ed)|benchmark|"
    r"introduc(?:e|es|ing)|announc(?:e|es|ed)|version|v\d+(?:\.\d+)+|turbo|speed[- ]?up|"
    r"quantiz(?:ed|ation)|lora|agent|mcp|model|feature|changelog|preview|alpha|beta)\b",
    re.I,
)
_CN_FRONT_RE = re.compile(r"(发布|更新|开源|上线|实测|评测|教程|工作流|加速|优化|新功能|新模型|重磅|对比|迁移|插件|补丁)")


def now_ts() -> int:
    return int(time.time())


def iso_now() -> str:
    return datetime.now(TZ).isoformat(timespec="seconds")


def ts_to_iso(ts: int) -> str:
    return datetime.fromtimestamp(int(ts), TZ).isoformat(timespec="seconds")


def json_read(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def settings() -> dict:
    s = json_read(SETTINGS_FILE, {})
    if not isinstance(s, dict):
        s = {}
    s.setdefault("site_name", "前沿雷达")
    s.setdefault("version", "1.0.0")
    s.setdefault("host", "127.0.0.1")
    s.setdefault("port", 8797)
    s.setdefault("db", "data/frontier.db")
    s.setdefault("refresh_minutes", 60)
    s.setdefault("fetch_timeout", 12)
    s.setdefault("max_workers", 8)
    s.setdefault("per_feed_cap", 24)
    s.setdefault("keep_days", 60)
    s.setdefault("ollama_url", "http://127.0.0.1:11434")
    s.setdefault("ollama_model", "qwen3:14b")
    s.setdefault("translate_timeout", 90)
    s.setdefault("background_timeout", 90)
    s.setdefault("auto_refresh", True)
    s.setdefault("proxy", "")
    s.setdefault("qbrief_enabled", True)
    s.setdefault("qbrief_hour", 8)
    s.setdefault("qbrief_hours", 24)
    s.setdefault("qbrief_timeout", 600)
    return s


def db_path() -> Path:
    envp = os.environ.get("FRONTIER_DB")
    if envp:
        return Path(envp)
    raw = settings().get("db") or "data/frontier.db"
    p = Path(raw)
    return p if p.is_absolute() else ROOT / p


def load_projects() -> list[dict]:
    d = json_read(PROJECTS_FILE, {})
    xs = d.get("projects") if isinstance(d, dict) else d
    out = []
    for x in xs or []:
        if isinstance(x, dict) and x.get("id"):
            out.append(x)
    return out


def load_sources() -> list[dict]:
    d = json_read(SOURCES_FILE, {})
    xs = d.get("sources") if isinstance(d, dict) else d
    out = []
    for x in xs or []:
        if isinstance(x, dict) and x.get("id") and x.get("url"):
            if x.get("enabled", True):
                out.append(x)
    return out


def source_pace(source: dict) -> str:
    """快源: 刷新间隔 < 6h（新闻/arXiv/博客）；慢源: >= 6h（期刊等低频源）。"""
    try:
        mins = int((source or {}).get("refresh_minutes") or 60)
    except Exception:
        mins = 60
    return "slow" if mins >= 360 else "fast"


def project_map() -> dict:
    return {p["id"]: p for p in load_projects()}


def sha1(s: str) -> str:
    return hashlib.sha1(s.encode("utf-8", "replace")).hexdigest()


def clean_html(raw: str, max_len: int = 600) -> str:
    s = str(raw or "")
    s = re.sub(r"<script[\s\S]*?</script>", " ", s, flags=re.I)
    s = re.sub(r"<style[\s\S]*?</style>", " ", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:max_len]


def clean_title(raw: str) -> str:
    s = clean_html(raw, 400)
    return s.strip(" \t\r\n-—|")


def canonical_link(url: str) -> str:
    try:
        u = urllib.parse.urlsplit(url.strip())
        if not u.scheme or not u.netloc:
            return url.strip()
        q = [(k, v) for k, v in urllib.parse.parse_qsl(u.query, keep_blank_values=True)
             if not k.lower().startswith("utm_")]
        return urllib.parse.urlunsplit((u.scheme.lower(), u.netloc.lower(), u.path or "/",
                                        urllib.parse.urlencode(q), ""))
    except Exception:
        return url.strip()


def frontier_tag(title: str, summary: str = "") -> bool:
    txt = (title or "") + " " + (summary or "")[:300]
    return bool(_FRONT_RE.search(txt) or _CN_FRONT_RE.search(txt))


def setup_logging():
    import logging
    logger = logging.getLogger("frontier-radar")
    if logger.handlers:
        return logger
    logger.setLevel(logging.INFO)
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    sh = logging.StreamHandler(sys.stdout)
    sh.setFormatter(fmt)
    logger.addHandler(sh)
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        fh = logging.FileHandler(DATA_DIR / "server.log", encoding="utf-8")
        fh.setFormatter(fmt)
        logger.addHandler(fh)
    except OSError:
        pass
    return logger
