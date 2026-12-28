# -*- coding: utf-8 -*-
"""Local-Ollama background generator with SQLite cache (no external calls)."""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
import urllib.request

from common import settings

PROMPT = """你是项目前沿情报编辑。请根据下面提供的标题、来源、摘要与关联项目信息，用简体中文写一段 180-320 字的「背景介绍」，帮助读者快速理解这条消息与我们的哪些自研项目相关、来龙去脉、相关方以及为什么值得关注。
要求：
1. 严格只依据给定信息，不编造未提供的数字、日期、人物、地点或事实；信息不足时只写能确认的部分，并简短说明信息有限。
2. 用简体中文输出，外文材料也请用中文写。
3. 2-3 个自然段，不要小标题、序号、项目符号或引号。
4. 只输出正文，不要解释你做了什么。

{material}
"""


def _endpoint() -> str:
    cfg = settings()
    return (os.environ.get("OLLAMA_URL") or cfg.get("ollama_url") or "http://127.0.0.1:11434").rstrip("/")


def _model() -> str:
    cfg = settings()
    return os.environ.get("OLLAMA_MODEL") or cfg.get("ollama_model") or "qwen3:14b"


def _timeout() -> float:
    cfg = settings()
    try:
        return max(10.0, float(os.environ.get("OLLAMA_BACKGROUND_TIMEOUT") or cfg.get("background_timeout") or 90))
    except Exception:
        return 90.0


def _ensure_table(conn) -> None:
    conn.execute(
        "CREATE TABLE IF NOT EXISTS backgrounds ("
        "cache_key TEXT PRIMARY KEY, body TEXT, provider TEXT, created_at TEXT)"
    )
    conn.commit()


def _cache_key(key: str, material: str) -> str:
    return (str(key or "").strip() or hashlib.sha1(material.encode("utf-8")).hexdigest())[:120]


def generate_background(material: str, kind: str = "项目前沿情报", timeout: float | None = None) -> str:
    material = (material or "").strip()
    if not material:
        raise RuntimeError("没有可用于生成背景介绍的内容")
    prompt = PROMPT.format(material=material[:2400])
    payload = {
        "model": _model(),
        "prompt": prompt,
        "stream": False,
        "think": False,
        "keep_alive": "5m",
        "options": {"temperature": 0.2, "num_predict": 560},
    }
    req = urllib.request.Request(
        _endpoint() + "/api/generate",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=max(10.0, float(timeout or _timeout()))) as resp:
        data = json.loads(resp.read().decode("utf-8", "replace"))
    out = str(data.get("response") or "").strip()
    out = re.sub(r"<think>.*?</think>", "", out, flags=re.S).strip().strip('"').strip()
    if not out:
        raise RuntimeError("Ollama 返回空背景介绍")
    return out


def background_for(conn, key: str, material: str, kind: str = "项目前沿情报", timeout: float | None = None) -> dict:
    t0 = time.time()
    material = (material or "").strip()
    if not material:
        return {"ok": False, "error": "no content for background"}
    try:
        _ensure_table(conn)
        ck = _cache_key(key, material)
        row = conn.execute("SELECT body, provider FROM backgrounds WHERE cache_key=?", (ck,)).fetchone()
        if row and row["body"]:
            return {"ok": True, "background": row["body"], "provider": row["provider"],
                    "cached": True, "elapsed_ms": int((time.time() - t0) * 1000)}
        body = generate_background(material, kind=kind, timeout=timeout)
        provider = "ollama:" + _model()
        conn.execute(
            "INSERT INTO backgrounds(cache_key,body,provider,created_at) VALUES(?,?,?,?) "
            "ON CONFLICT(cache_key) DO UPDATE SET body=excluded.body, provider=excluded.provider, "
            "created_at=excluded.created_at",
            (ck, body, provider, time.strftime("%Y-%m-%dT%H:%M:%S%z")),
        )
        conn.commit()
        return {"ok": True, "background": body, "provider": provider, "cached": False,
                "elapsed_ms": int((time.time() - t0) * 1000)}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": "背景介绍生成失败：%s: %s" % (type(exc).__name__, str(exc)[:160])}
