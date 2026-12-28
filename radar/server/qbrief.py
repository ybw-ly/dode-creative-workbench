# -*- coding: utf-8 -*-
"""Qwen 可落地简报：二次整理（按 协议/训练/部署 分桶）+ 本机 Qwen 生成简报。

数据源：frontier-radar 学科前沿 4 组中带「可落地」标签的条目。
输出：data/qwen-briefings/YYYY-MM-DD.md + kv「qbrief_latest」。
只调用本机 Ollama 兼容端点（settings.ollama_url，即 11434 桥），不联网。
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.request
from pathlib import Path

from classify import SCIENCE_GROUPS
from common import DATA_DIR, TZ, iso_now, now_ts, settings, ts_to_iso

OUT_DIR = DATA_DIR / "qwen-briefings"

BUCKETS = [
    ("协议 / 规范", re.compile(
        r"(?<![a-z])(?:specifications?|rfc(?:\s?\d+)?|schema)(?![a-z])|"
        r"(?:communication|network|wire|application|transport|security|consensus|open|standard|agent)\s+protocols?|"
        r"protocols?\s+(?:specification|standard|stack|layer|implementation)|"
        r"\b(?:mcp|a2a|json-rpc|oauth|oidc)\b|"
        r"协议|规范|标准|接口", re.I)),
    ("本地可训练（小模型 / 微调 / 数据集）", re.compile(
        r"fine[- ]?tun\w*|\blora\b|qlora|pretrain\w*|"
        r"(?:small|tiny|compact|lightweight)\s+(?:language\s+)?models?|\bslms?\b|"
        r"微调|训练|数据集|蒸馏|小模型", re.I)),
    ("本地可部署（权重 / 推理 / 工具）", re.compile(
        r"open[- ]sourc\w*|open[- ]weights?|(?:model|released|pretrained)\s+weights|"
        r"\bgguf\b|\bonnx\b|llama\.cpp|\bvllm\b|\bollama\b|tensorrt|sglang|"
        r"\bdeploy\w*|inference engine|\bbenchmark suite|toolkit|"
        r"开源|权重|量化|部署|推理|工具", re.I)),
]
OTHER = "其他值得看"

PROMPT = """你是「前沿雷达」的简报编辑。下面是过去 {hours} 小时按「可落地」关键词筛出的 {total} 条，已按主题分桶；每个桶标题里带了条数。

请用简体中文写一份「可落地前沿简报」，Markdown 输出：

# 可落地简报 · {date}

一句话概览（写清今天共 {total} 条、最值得看的是哪条）。

## 协议 / 规范
## 本地可训练（小模型 / 微调 / 数据）
## 本地可部署（权重 / 推理 / 工具）
## 其他值得看

硬性要求：
1. 四个桶标题与顺序照抄，不许增删改名。
2. 材料里某桶条数 > 0，该桶就必须写条目（最多 3 条，少于 3 条全写）。每条一行，格式是「- [编号] 中文标题｜说明」；「说明」是 15-40 字的一句中文字，讲清这条为什么可落地、能拿来怎么用，不要照抄本要求的字样，也不要留空。只要该桶有条目，绝不许写「今日无」。
3. 只有材料里写明「（本桶今日无条目）」的桶，才写「（今日无）」。
4. 严格依据给定材料，不编造标题、作者、数字、日期或链接；编号必须来自材料。
5. 只输出 Markdown 正文，不要解释你做了什么。
6. 总长 500-1000 字。

材料：
{material}
"""


def _endpoint() -> str:
    cfg = settings()
    return (os.environ.get("OLLAMA_URL") or cfg.get("ollama_url") or "http://127.0.0.1:11434").rstrip("/")


def _model() -> str:
    cfg = settings()
    return os.environ.get("OLLAMA_MODEL") or cfg.get("ollama_model") or "qwen3:14b"


def _timeout() -> float:
    try:
        cfg = settings()
        return max(30.0, float(os.environ.get("OLLAMA_QBRIEF_TIMEOUT") or cfg.get("qbrief_timeout") or 600))
    except Exception:
        return 600.0


def collect(conn, hours: float = 24) -> list[dict]:
    """过去 hours 小时内、学科前沿 4 组、带「可落地」标签的条目。"""
    cutoff = now_ts() - int(float(hours) * 3600)
    cats = sorted(SCIENCE_GROUPS)
    sql = ("SELECT id, title, source_name, category, summary, published_ts, tags, link "
           "FROM articles WHERE category IN (%s) AND tags LIKE ? AND published_ts >= ? "
           "ORDER BY published_ts DESC LIMIT 200" % ",".join("?" for _ in cats))
    rows = conn.execute(sql, cats + ['%"可落地"%', cutoff]).fetchall()
    out = []
    for r in rows:
        out.append({"id": r["id"], "title": r["title"], "source_name": r["source_name"],
                    "category": r["category"], "summary": r["summary"] or "",
                    "published_ts": r["published_ts"], "link": r["link"]})
    return out


def bucketize(items: list[dict]) -> dict:
    buckets = {name: [] for name, _ in BUCKETS}
    buckets[OTHER] = []
    for it in items:
        txt = (it.get("title") or "") + " " + (it.get("summary") or "")
        placed = False
        for name, rx in BUCKETS:
            if rx.search(txt):
                buckets[name].append(it)
                placed = True
                break
        if not placed:
            buckets[OTHER].append(it)
    return buckets


def build_material(buckets: dict, per_bucket: int = 12, total_cap: int = 36) -> tuple[str, int]:
    lines, n = [], 0
    for name, items in buckets.items():
        lines.append("## %s（%d 条）" % (name, len(items)))
        if not items:
            lines.append("（本桶今日无条目）")
            continue
        shown = 0
        for it in items[:per_bucket]:
            if n >= total_cap:
                break
            n += 1
            shown += 1
            lines.append("[%d] %s | %s | %s | %s" % (
                n, it["title"], it.get("source_name") or "", it.get("category") or "",
                (it.get("summary") or "").replace("\n", " ")[:200]))
        lines.append("（本桶共 %d 条，列出 %d 条）" % (len(items), shown))
    return "\n".join(lines), n


def generate(material: str, hours: int, date_str: str, total: int = 0, timeout: float | None = None) -> str:
    if not material.strip():
        raise RuntimeError("没有可写入简报的材料")
    prompt = PROMPT.format(hours=hours, date=date_str, total=total, material=material[:8000])
    payload = {
        "model": _model(), "prompt": prompt, "stream": False, "think": False, "keep_alive": "5m",
        "options": {"temperature": 0.2, "num_predict": 1400},
    }
    req = urllib.request.Request(
        _endpoint() + "/api/generate",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json"}, method="POST")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=max(30.0, float(timeout or _timeout()))) as resp:
        data = json.loads(resp.read().decode("utf-8", "replace"))
    out = str(data.get("response") or "").strip()
    out = re.sub(r"<think>.*?</think>", "", out, flags=re.S).strip().strip('"').strip()
    if not out:
        raise RuntimeError("Qwen 返回空简报")
    return out


def run(conn, hours: float = 24, dry: bool = False, force: bool = False) -> dict:
    """生成（或 dry-run 只做二次整理）。写 kv 与文件。"""
    from datetime import datetime
    from db import kv_get, kv_set

    now = datetime.now(TZ)
    date_str = now.strftime("%Y-%m-%d")
    items = collect(conn, hours)
    buckets = bucketize(items)
    counts = {k: len(v) for k, v in buckets.items()}
    material, n = build_material(buckets)
    if dry:
        return {"ok": True, "dry": True, "count": len(items), "buckets": counts, "material": material[:1500]}
    if not items:
        res = {"ok": False, "error": "过去 %g 小时内没有可落地条目" % hours, "count": 0}
        kv_set(conn, "qbrief_last_attempt", {"at": iso_now(), "ts": time.time(), "ok": False, "error": res["error"]})
        return res
    t0 = time.time()
    try:
        text = generate(material, int(hours), date_str, len(items))
    except Exception as exc:  # noqa: BLE001
        res = {"ok": False, "error": "%s: %s" % (type(exc).__name__, str(exc)[:180]), "count": len(items)}
        kv_set(conn, "qbrief_last_attempt", {"at": iso_now(), "ts": time.time(), "ok": False, "error": res["error"]})
        return res
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / (date_str + ".md")
    path.write_text(text + "\n", encoding="utf-8")
    rec = {"ok": True, "date": date_str, "generated_at": iso_now(), "hours": hours, "count": len(items),
           "buckets": counts, "model": _model(), "elapsed": round(time.time() - t0, 1),
           "path": str(path), "markdown": text}
    kv_set(conn, "qbrief_latest", rec)
    kv_set(conn, "qbrief_last_attempt", {"at": iso_now(), "ts": time.time(), "ok": True})
    return rec


def load_latest(conn) -> dict:
    from db import kv_get
    rec = kv_get(conn, "qbrief_latest", None)
    if isinstance(rec, dict) and rec.get("ok"):
        return rec
    return {"ok": False, "error": "还没有生成过简报"}
