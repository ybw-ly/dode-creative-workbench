/* frontier-radar shared front-end helpers (no dependencies) */
(function () {
  'use strict';
  const FR = {};
  FR.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]);
    });
  };
  FR.api = async function (path, opts) {
    const r = await fetch(path, opts || {});
    let data = null;
    try { data = await r.json(); } catch (e) { data = { ok: false, error: 'HTTP ' + r.status }; }
    if (!r.ok) throw new Error((data && (data.error || data.message)) || ('HTTP ' + r.status));
    return data;
  };
  FR.post = function (path, body) {
    return FR.api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  };
  FR.fmtTime = function (iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    const p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  };
  FR.ago = function (iso) {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (isNaN(t)) return '';
    const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return s + ' 秒前';
    if (s < 3600) return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    return Math.floor(s / 86400) + ' 天前';
  };
  FR.host = function (url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  };
  FR.qs = function (name) {
    try { return new URLSearchParams(location.search).get(name) || ''; } catch (e) { return ''; }
  };
  FR.CAT_COLORS = {
    '机器学习': '#22d3ee', '物理': '#fb923c', '数学': '#facc15', '科学媒体': '#e879f9',
    'AI 视频与图像': '#818cf8', '音频与阅读': '#f472b6', '知识管理与内容工具': '#34d399',
    '跑团与桌面创作': '#f59e0b', '情报聚合与数据': '#38bdf8', '本地基础设施与工具': '#a3e635',
    'AI 模型与 Agent': '#c084fc', '阅读与出版': '#f472b6', 'ACG 与游戏': '#fb7185', '综合前沿': '#94a3b8'
  };
  FR.catColor = function (c) { return FR.CAT_COLORS[c] || '#94a3b8'; };
  window.FR = FR;
})();
