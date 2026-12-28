# -*- coding: utf-8 -*-
"""Match an article to registered projects by keywords and derive category/tags."""
from __future__ import annotations

import re

from common import frontier_tag, load_projects

_CACHE = {"projects": None}
# 学科前沿组：不走 示例项目关键词匹配，分类直接落学科名（避免误挂无关项目）
SCIENCE_GROUPS = {"机器学习", "物理", "数学", "科学媒体"}
# 「可落地」信号：能写成协议/规范、能在本机训练小模型、能下载部署到本地
_ACTIONABLE_RE = re.compile(
    r"(open[- ]source|open[- ]weights?|we release|we are releasing|code (?:is|will be) (?:available|released)|"
    r"github\.com|huggingface\.co|checkpoints?|gguf|onnx|quantiz|qlora|\blora\b|fine[- ]?tun|distill|"
    r"on[- ]device|edge devices?|deploy(?:ed|ment|ing)?|inference engine|small language model|\bslm\b|"
    r"benchmark suite|toolkit|llama\.cpp|\bvllm\b|ollama|tensorrt|sglang|"
    r"protocol|specification|\brfc\b|schema|"
    r"开源|权重|本地(?:运行|部署|训练)|协议|规范|微调|量化|蒸馏|小模型|数据集|部署|推理)", re.I)


def actionable_tag(title: str, summary: str = "") -> bool:
    txt = (title or "") + " " + (summary or "")[:600]
    return bool(_ACTIONABLE_RE.search(txt))
# unmatched fallback: keep categories aligned with the site's core groups
GROUP_CAT = {
    "视频与图像生成": "AI 视频与图像",
    "AI 模型与 Agent": "AI 模型与 Agent",
    "音频与语音": "音频与阅读",
    "阅读与出版": "阅读与出版",
    "知识管理": "知识管理与内容工具",
    "跑团与 3D": "跑团与桌面创作",
    "本地推理与自托管": "本地基础设施与工具",
    "安全与自托管": "本地基础设施与工具",
    "ACG 与游戏": "ACG 与游戏",
    "关键词前沿 · Google News": "综合前沿",
}


def projects() -> list[dict]:
    if _CACHE["projects"] is None:
        _CACHE["projects"] = load_projects()
    return _CACHE["projects"]


def clear_cache() -> None:
    _CACHE["projects"] = None


def _kw_counts(kw: str, title_l: str, summary_l: str):
    """ASCII keywords match at token boundaries (optional plural s/es); CJK uses substring."""
    k = str(kw or "").lower().strip()
    if not k:
        return 0, 0
    if re.search(r"[a-z0-9]", k) and not re.search(r"[\u3400-\u9fff]", k):
        pat = re.compile(r"(?<![a-z0-9])" + re.escape(k) + r"(?:s|es)?(?![a-z0-9])")
        return len(pat.findall(title_l)), len(pat.findall(summary_l))
    return title_l.count(k), summary_l.count(k)


def match_projects(title: str, summary: str = "", source: dict | None = None, limit: int = 5) -> dict:
    """Return matched projects (best first), primary category, tags and score."""
    hay_t = (title or "").lower()
    hay_s = (summary or "").lower()
    grp = (source or {}).get("group") or ""
    if grp in SCIENCE_GROUPS:
        tags = []
        if frontier_tag(title, summary):
            tags.append("前沿")
        if source and ("arxiv" in str(source.get("url", "")).lower() or str(source.get("id", "")).startswith("arxiv")):
            tags.append("论文")
        if actionable_tag(title, summary):
            tags.append("可落地")
        return {"projects": [], "category": grp, "tags": tags,
                "score": round((4.0 if "前沿" in tags else 0.0) + (2.0 if "可落地" in tags else 0.0), 2)}
    hits = []
    matched_kws = []
    for p in projects():
        score = 0.0
        kws_hit = []
        for kw in p.get("keywords") or []:
            ct, cs = _kw_counts(kw, hay_t, hay_s)
            if ct or cs:
                w = 1.0 + min(len(str(kw)), 24) / 24.0
                score += (ct * 3.0 + cs * 1.0) * w
                kws_hit.append(kw)
                if ct:
                    matched_kws.append(kw)
        if score >= 2.0:
            hits.append((score, p, kws_hit))
    hits.sort(key=lambda x: (-x[0], x[1].get("name", "")))
    top = hits[:limit]
    out_projects = [{"id": p["id"], "name": p["name"], "category": p["category"], "score": round(sc, 1)}
                    for sc, p, _ in top]
    if top:
        category = top[0][1]["category"]
    else:
        category = GROUP_CAT.get(grp, grp or "综合前沿")
    seen, tags = set(), []
    for kw in matched_kws:
        k = kw.lower()
        if k in seen:
            continue
        seen.add(k)
        tags.append(kw)
        if len(tags) >= 6:
            break
    tags2 = [str(x) for x in tags]
    if frontier_tag(title, summary):
        tags2.append("前沿")
    if source and ("arxiv" in str(source.get("url", "")).lower() or str(source.get("id", "")).startswith("arxiv")):
        if "论文" not in tags2:
            tags2.append("论文")
    if source and any(x in str(source.get("id", "")) for x in ("rel", "releases")):
        if "发布" not in tags2:
            tags2.append("发布")
    score_total = round((top[0][0] if top else 0.0) + (4.0 if "前沿" in tags2 else 0.0)
                        + (2.0 if "发布" in tags2 else 0.0), 2)
    return {"projects": out_projects, "category": category, "tags": tags2, "score": score_total}


def project_counts(articles_projects) -> dict:
    out = {}
    for ids in articles_projects:
        for pid in ids or []:
            out[pid] = out.get(pid, 0) + 1
    return out
