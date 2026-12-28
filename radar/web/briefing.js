(function () {
  'use strict';
  const $ = function (s) { return document.querySelector(s); };
  const api = FR.api, esc = FR.esc;
  let days = 3;
  async function load() {
    $('#briefGrid').innerHTML = '<div class="empty">生成简报中…</div>';
    try {
      const d = await api('/api/briefing?days=' + days);
      $('#briefTitle').textContent = '每日简报 · 近 ' + d.window_days + ' 天';
      $('#bMeta').innerHTML = '<b>概览</b>：时间窗内共 <b>' + d.total + '</b> 条消息，其中 <b>' + d.matched + '</b> 条命中已登记项目；生成时间 ' + esc(FR.fmtTime(d.generated_at)) + '。仅依据标题/摘要做规则归类，原文链接见各条标题。';
      const tp = $('#topProjects');
      if ((d.top_projects || []).length) {
        tp.hidden = false;
        tp.innerHTML = '<b>本期最活跃项目</b>：' + d.top_projects.map(function (p) {
          return '<a class="pp" href="/?project=' + encodeURIComponent(p.id) + '">' + esc(p.name) + ' · ' + p.count + '</a>';
        }).join('');
      } else tp.hidden = true;
      const grid = $('#briefGrid');
      if (!(d.groups || []).length) { grid.innerHTML = '<div class="empty">这个时间窗里没有消息。</div>'; return; }
      grid.innerHTML = d.groups.map(function (g) {
        return '<section class="brief-card"><h3 style="color:' + FR.catColor(g.category) + '">' + esc(g.category) + ' <span class="muted small">（' + g.count + ' 条）</span></h3>'
          + g.items.map(function (it) {
            const pj = (it.projects_detail || []).map(function (p) { return esc(p.name); }).join(' / ');
            return '<div class="brief-item"><div class="bt"><a href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title_zh || it.title) + '</a></div>'
              + '<div class="bm">' + esc(it.source_name || it.source_id) + ' · ' + esc(FR.fmtTime(it.published_at)) + (pj ? ' · 关联：' + pj : '') + ' · 前沿分 ' + Math.round(it.score || 0) + '</div></div>';
          }).join('') + '</section>';
      }).join('');
    } catch (e) {
      $('#briefGrid').innerHTML = '<div class="empty">简报加载失败：' + esc(e.message) + '</div>';
      $('#bMeta').textContent = '加载失败';
    }
  }
  async function loadQbrief() {
    const box = $('#qbriefBody');
    try {
      const d = await api('/api/qbrief');
      if (!d || !d.ok || !d.markdown) {
        box.textContent = '还没有生成过（每天 08:00 后自动生成；也可跑 scripts\\qwen_briefing.py 手动生成）。' + ((d && d.error) ? ' ' + d.error : '');
        return;
      }
      box.innerHTML = '<div class="muted small">生成于 ' + esc(FR.fmtTime(d.generated_at)) + ' · 模型 ' + esc(d.model || '') +
        ' · 条目 ' + (d.count || 0) + ' · 原文在 data/qwen-briefings/' + esc(d.date || '') + '.md</div>' +
        '<pre style="white-space:pre-wrap;font:inherit;margin:8px 0 0">' + esc(d.markdown) + '</pre>';
    } catch (e) {
      box.textContent = '加载失败：' + e.message;
    }
  }
  loadQbrief();
  document.querySelectorAll('#bWindows button[data-days]').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('#bWindows button[data-days]').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active'); days = Number(b.dataset.days || 3); load();
    };
  });
  $('#btnPrint').onclick = function () { window.print(); };
  load();
})();
