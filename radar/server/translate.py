# -*- coding: utf-8 -*-
"""Local-only translation for frontier-radar via Ollama-compatible endpoint + SQLite cache."""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
import urllib.request

from common import settings

PROMPT = (
    "你是科技与开源项目情报翻译器。把下面标题或摘要翻译成简体中文；科技产品名、模型名、"
    "项目名、框架名（如 ComfyUI、MiniMax H3、Qwen4、Basalt、LoRA、EPUB、Foundry VTT、"
    "Cloudflare Tunnel、LoRA、TTS、MCP、OpenCode）保留原文或按通行译名，不要编造。"
    "只输出译文，不要解释、不要加引号。\n\n文本：\n{text}"
)


def _endpoint() -> str:
    cfg = settings()
    return (os.environ.get("OLLAMA_URL") or cfg.get("ollama_url") or "http://127.0.0.1:11434").rstrip("/")


def _model() -> str:
    cfg = settings()
    return os.environ.get("OLLAMA_MODEL") or cfg.get("ollama_model") or "qwen3:14b"


def _timeout() -> float:
    cfg = settings()
    try:
        return max(10.0, float(os.environ.get("OLLAMA_TRANSLATE_TIMEOUT") or cfg.get("translate_timeout") or 90))
    except Exception:
        return 90.0


def _ensure_table(conn) -> None:
    conn.execute(
        "CREATE TABLE IF NOT EXISTS translations ("
        "cache_key TEXT PRIMARY KEY, source_text TEXT, target TEXT, "
        "translated TEXT, provider TEXT, created_at TEXT)"
    )
    conn.commit()


def _cache_key(text: str, target: str) -> str:
    return hashlib.sha1((target + "|" + text).encode("utf-8")).hexdigest()


def _ollama(text: str, timeout: float | None = None) -> str:
    payload = {
        "model": _model(),
        "prompt": PROMPT.format(text=text[:1500]),
        "stream": False,
        "think": False,
        "keep_alive": "5m",
        "options": {"temperature": 0.1, "num_predict": 480},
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
    out = re.sub(r"<think>.*?</think>", "", out, flags=re.S).strip()
    if not out:
        raise RuntimeError("ollama 返回空译文")
    return out.strip('"').strip()


def translate_text(conn, text: str, target: str = "zh-CN") -> dict:
    raw = str(text or "").strip()
    if not raw:
        return {"ok": False, "error": "empty text"}
    raw = raw[:1500]
    target = str(target or "zh-CN").strip() or "zh-CN"
    t0 = time.time()
    try:
        _ensure_table(conn)
        key = _cache_key(raw, target)
        row = conn.execute("SELECT translated, provider FROM translations WHERE cache_key=?", (key,)).fetchone()
        if row and row["translated"]:
            return {"ok": True, "translated": row["translated"], "provider": row["provider"],
                    "cached": True, "elapsed_ms": int((time.time() - t0) * 1000)}
        out = _ollama(raw)
        provider = "ollama:" + _model()
        conn.execute(
            "INSERT INTO translations(cache_key,source_text,target,translated,provider,created_at) "
            "VALUES(?,?,?,?,?,?) ON CONFLICT(cache_key) DO UPDATE SET translated=excluded.translated, "
            "provider=excluded.provider, created_at=excluded.created_at",
            (key, raw[:400], target, out, provider, time.strftime("%Y-%m-%dT%H:%M:%S%z")),
        )
        conn.commit()
        return {"ok": True, "translated": out, "provider": provider, "cached": False,
                "elapsed_ms": int((time.time() - t0) * 1000)}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": "translate failed: %s: %s" % (type(exc).__name__, str(exc)[:160])}
