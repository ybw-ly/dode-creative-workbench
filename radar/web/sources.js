(function () {
  'use strict';
  const $ = function (s) { return document.querySelector(s); };
  const api = FR.api, esc = FR.esc, post = FR.post;
  async function load() {
    try {
      const d = await api('/api/sources');
      const xs = d.sources || [];
      const ok = xs.filter(function (x) { return x.last_status === 'ok'; }).length;
      const err = xs.filter(function (x) { return x.last_status === 'error'; }).length;
      const wait = xs.length - ok - err;
      $('#srcSummary').textContent = '共 ' + xs.length + ' 个信源：成功 ' + ok + ' · 失败 ' + err + ' · 未抓取 ' + wait;
      $('#srcTable tbody').innerHTML = xs.map(function (s) {
        const cls = s.last_status === 'ok' ? 'ok' : (s.last_status === 'error' ? 'err' : 'wait');
        const label = s.last_status === 'ok' ? '正常' : (s.last_status === 'error' ? '失败' : '待抓取');
        return '<tr><td><span class="pill ' + cls + '">' + label + '</span></td>'
          + '<td><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.name || s.id) + '</a><div class="muted small">' + esc(s.id) + ' · ' + esc(s.lang || '') + '</div></td>'
          + '<td>' + esc(s.group_name || '') + '</td>'
          + '<td class="small">' + (s.pace === 'slow' ? '慢源' : '快源') + (s.refresh_minutes ? ' · ' + s.refresh_minutes + ' 分钟' : '') + '</td>'
          + '<td class="small">' + (s.last_fetch_at ? esc(FR.fmtTime(s.last_fetch_at)) : '—') + '</td>'
          + '<td>' + (s.last_count != null ? s.last_count : '—') + '</td><td>' + (s.total_count != null ? s.total_count : '—') + '</td>'
          + '<td>' + (s.last_elapsed != null ? s.last_elapsed + 's' : '—') + '</td>'
          + '<td class="small err">' + esc(s.last_error || '') + '</td></tr>';
      }).join('');
    } catch (e) {
      $('#srcSummary').textContent = '加载失败：' + e.message;
    }
  }
  $('#btnRefresh2').onclick = async function () {
    const msg = $('#srcMsg');
    try {
      await post('/api/refresh', {});
      msg.textContent = '刷新中…';
      const poll = setInterval(async function () {
        try {
          const st = await api('/api/refresh/status');
          const s = st.state || {};
          if (s.running) msg.textContent = '刷新中 ' + (s.current || 0) + '/' + (s.total || 0) + '…';
          else { clearInterval(poll); msg.textContent = '刷新完成，新增 ' + (s.inserted || 0) + ' 条'; load(); }
        } catch (e) { clearInterval(poll); msg.textContent = '状态获取失败：' + e.message; }
      }, 1500);
    } catch (e) { msg.textContent = '刷新失败：' + e.message; }
  };
  load();
})();
