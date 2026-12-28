(function () {
  'use strict';
  const $ = function (s) { return document.querySelector(s); };
  const api = FR.api, esc = FR.esc, post = FR.post;
  const state = {
    meta: null, project: '', category: '', group: '', pace: '', q: '', days: 7, sort: 'new',
    matchedOnly: false, actionableOnly: false, limit: 40, offset: 0, total: 0, items: [], loading: false,
    autoTranslate: localStorage.getItem('frontier:autoTranslate') !== '0'
  };
  const trCache = new Map();
  const trQueue = [];
  let trActive = 0;

  function hasCJK(s) { return /[\u3400-\u9fff]/.test(String(s || '')); }

  function enqueueTranslate(text, onDone) {
    if (!text || trActive >= 2) {
      if (trActive >= 2) { trQueue.push([text, onDone]); return; }
    }
    if (!text) return;
    if (trCache.has(text)) { onDone(trCache.get(text)); return; }
    trActive++;
    post('/api/translate', { text: text, target: 'zh-CN' }).then(function (d) {
      const out = d && d.ok ? d.translated : '';
      if (out) trCache.set(text, out);
      try { onDone(out); } catch (e) {}
    }).catch(function () { try { onDone(''); } catch (e) {} }).finally(function () {
      trActive--;
      pumpTranslate();
    });
  }
  function pumpTranslate() {
    while (trActive < 2 && trQueue.length) {
      const job = trQueue.shift();
      enqueueTranslate(job[0], job[1]);
    }
  }
  function translateCard(it, el) {
    if (!state.autoTranslate || !el || el.dataset.trDone === '1') return;
    const tEl = el.querySelector('.title-main');
    const sEl = el.querySelector('.summary-main');
    const needTitle = it.title && !hasCJK(it.title) && !it.title_zh;
    const needSummary = it.summary && !hasCJK(it.summary) && !it.summary_zh;
    if (!needTitle && !needSummary) { el.dataset.trDone = '1'; return; }
    el.dataset.trDone = '1';
    if (needTitle) {
      enqueueTranslate(it.title, function (out) {
        if (!out) return;
        it.title_zh = out;
        if (tEl) tEl.textContent = out;
        const trBtn = el.querySelector('.btn-trans');
        if (trBtn) trBtn.hidden = true;
      });
    }
    if (needSummary) {
      enqueueTranslate(it.summary, function (out) {
        if (!out) return;
        it.summary_zh = out;
        if (sEl) sEl.textContent = out;
      });
    }
  }
  function displayTitle(it) {
    if (state.autoTranslate && it.title_zh) return it.title_zh;
    return it.title;
  }
  function displaySummary(it) {
    if (state.autoTranslate && it.summary_zh) return it.summary_zh;
    return it.summary || '';
  }

  function renderStats() {
    const m = state.meta;
    if (!m) return;
    $('#st7').textContent = (m.window_counts && m.window_counts['7']) ? m.window_counts['7'].total : m.total;
    $('#st30').textContent = (m.window_counts && m.window_counts['30']) ? m.window_counts['30'].total : m.total;
    $('#stP').textContent = (m.projects || []).length;
    $('#stS').textContent = sourceCount || '–';
    const lr = m.last_refresh || {};
    $('#stR').textContent = lr.finished_at ? FR.fmtTime(lr.finished_at) : (m.updating ? '刷新中…' : '未刷新');
  }
  let sourceCount = '';

  function renderProjects() {
    const m = state.meta;
    const counts = (m.window_counts && m.window_counts['7'] && m.window_counts['7'].projects) || {};
    const box = $('#projectList');
    const cats = {};
    (m.projects || []).forEach(function (p) {
      (cats[p.category] = cats[p.category] || []).push(p);
    });
    let html = '<button class="p-item' + (state.project === '' ? ' active' : '') + '" data-pid="" type="button"><span class="p-name">全部项目</span><span class="p-cnt">' + (m.projects || []).length + '</span></button>';
    Object.keys(cats).forEach(function (cat) {
      html += '<div class="p-cat" style="color:' + FR.catColor(cat) + '">' + esc(cat) + '</div>';
      cats[cat].forEach(function (p) {
        html += '<button class="p-item' + (state.project === p.id ? ' active' : '') + '" data-pid="' + esc(p.id) + '" type="button" title="' + esc(p.desc || '') + '">'
          + '<span class="p-name">' + esc(p.name) + '</span><span class="p-cnt">' + (counts[p.id] || 0) + '</span></button>';
      });
    });
    box.innerHTML = html;
    box.querySelectorAll('.p-item').forEach(function (b) {
      b.onclick = function () { state.project = b.dataset.pid || ''; renderProjects(); loadArticles(true); };
    });
    $('#projCount').textContent = '（' + (m.projects || []).length + '，数字=近7天命中）';
  }

  function renderCats() {
    const m = state.meta;
    const box = $('#catChips');
    let html = '<button data-cat="" type="button" class="' + (state.category === '' ? 'active' : '') + '">全部分类</button>';
    (m.categories || []).forEach(function (c) {
      html += '<button data-cat="' + esc(c) + '" type="button" class="' + (state.category === c ? 'active' : '') + '" style="--cc:' + FR.catColor(c) + '">' + esc(c) + '</button>';
    });
    box.innerHTML = html;
    box.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () { state.category = b.dataset.cat || ''; renderCats(); loadArticles(true); };
    });
  }

  function emptyText() {
    if (state.project) {
      const p = (state.meta.projects || []).find(function (x) { return x.id === state.project; });
      return '当前时间窗内没有命中「' + (p ? p.name : state.project) + '」的消息；可切到 30 天/全部，或看其它项目。';
    }
    return '没有符合条件的消息。';
  }

  function cardHtml(it) {
    const title = displayTitle(it);
    const orig = (it.title_zh && it.title !== it.title_zh) ? it.title : '';
    const summary = displaySummary(it);
    const summaryOrig = (it.summary_zh && it.summary && it.summary !== it.summary_zh) ? it.summary : '';
    const cat = it.category || '综合前沿';
    const pj = (it.projects_detail || []).map(function (p) {
      return '<button type="button" class="pbadge" data-pid="' + esc(p.id) + '">' + esc(p.name) + '</button>';
    }).join('');
    const tags = (it.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
    const needTr = it.lang && !/^zh/i.test(it.lang) && !hasCJK(it.title);
    return '<article class="card" data-id="' + it.id + '">'
      + '<div class="card-top">'
      + '<span class="cat" style="--cc:' + FR.catColor(cat) + '">' + esc(cat) + '</span>'
      + '<span class="src">' + esc(it.source_name || it.source_id) + '</span>'
      + '<span class="dot">·</span><span class="time" title="' + esc(it.published_at || '') + '">' + FR.fmtTime(it.published_at) + ' <span class="ago">(' + FR.ago(it.published_at) + ')</span></span>'
      + (it.lang ? '<span class="lang">' + esc(it.lang) + '</span>' : '')
      + '<span class="score" title="规则前沿分：项目关键词命中 + 前沿/发布信号">前沿分 ' + (it.score != null ? Number(it.score).toFixed(0) : '0') + '</span>'
      + '</div>'
      + '<h3 class="title"><a class="title-main" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a></h3>'
      + (orig ? '<div class="orig-title">原文：' + esc(orig) + '</div>' : '')
      + (summary ? '<p class="summary summary-main">' + esc(summary) + '</p>' : '')
      + (summaryOrig ? '<details class="orig-sum"><summary>原文摘要</summary><p>' + esc(summaryOrig) + '</p></details>' : '')
      + '<div class="card-mid">' + (pj ? '<div class="pbadges"><span class="lbl">关联项目</span>' + pj + '</div>' : '<div class="pbadges"><span class="lbl muted">未匹配项目</span></div>') + '</div>'
      + '<div class="card-bot">' + tags
      + '<span class="spacer"></span>'
      + (needTr ? '<button class="btn-trans" type="button" title="翻译标题/摘要为中文">译</button>' : '')
      + '<button class="btn-bg" type="button">背景介绍</button>'
      + '<button class="btn-share" type="button">分享卡片</button>'
      + '<a class="raw" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">原文 ↗</a>'
      + '</div>'
      + '<div class="bg-panel" hidden></div>'
      + '</article>';
  }

  function bindCard(el, it) {
    el.querySelectorAll('.pbadge').forEach(function (b) {
      b.onclick = function () { state.project = b.dataset.pid; renderProjects(); loadArticles(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    });
    const trBtn = el.querySelector('.btn-trans');
    if (trBtn) trBtn.onclick = function () {
      const was = state.autoTranslate; state.autoTranslate = true; translateCard(it, el);
      trBtn.hidden = true;
    };
    const bgBtn = el.querySelector('.btn-bg');
    const bgPanel = el.querySelector('.bg-panel');
    bgBtn.onclick = function () {
      if (!bgPanel.hidden) { bgPanel.hidden = true; return; }
      bgPanel.hidden = false;
      if (it._bg) { bgPanel.textContent = it._bg; return; }
      bgPanel.innerHTML = '<span class="muted">本机模型正在生成背景介绍…</span>';
      api('/api/background?id=' + it.id).then(function (d) {
        if (d && d.ok) {
          it._bg = d.background;
          bgPanel.innerHTML = '<div class="bg-body">' + esc(d.background).replace(/\n/g, '<br>') + '</div>'
            + '<div class="bg-meta">来源：' + esc(d.provider || '本机 Ollama') + (d.cached ? ' · 缓存' : '') + ' · 仅依据标题/摘要生成</div>';
        } else {
          bgPanel.innerHTML = '<span class="err">' + esc((d && d.error) || '背景介绍生成失败（本机模型可能未启动）') + '</span>';
        }
      }).catch(function (e) { bgPanel.innerHTML = '<span class="err">背景介绍失败：' + esc(e.message) + '</span>'; });
    };
    el.querySelector('.btn-share').onclick = function () {
      const t = displayTitle(it);
      const orig = (it.title_zh && it.title !== it.title_zh) ? it.title : '';
      const pnames = (it.projects_detail || []).map(function (p) { return p.name; });
      if (!window.ShareCard) { alert('分享卡片脚本未加载'); return; }
      window.ShareCard.open({
        site: '前沿雷达 · 项目前沿情报', accent: '#5eead4', badge: it.category || '综合前沿',
        title: t, original: orig, summary: displaySummary(it), source: it.source_name || it.source_id,
        time: FR.fmtTime(it.published_at), tags: (it.tags || []).concat(pnames).slice(0, 8),
        url: it.link, note: '前沿雷达 · 仅管理员可见 · 规则匹配项目'
      });
    };
    if (state.autoTranslate) translateCard(it, el);
  }

  function renderFeed(append) {
    const feed = $('#feed');
    if (!append) feed.innerHTML = '';
    if (!state.items.length) {
      feed.innerHTML = '<div class="empty">' + esc(emptyText()) + '</div>';
      $('#btnMore').hidden = true;
      return;
    }
    if (!append) {
      const frag = document.createElement('div');
      frag.innerHTML = state.items.map(cardHtml).join('');
      const cards = Array.from(frag.children);
      cards.forEach(function (el) {
        feed.appendChild(el);
        const it = state.items.find(function (x) { return String(x.id) === el.dataset.id; });
        if (it) bindCard(el, it);
      });
      $('#btnMore').hidden = state.items.length >= state.total;
      return;
    }
    // append path handled by loadArticles
  }

  async function loadArticles(reset) {
    if (state.loading) return;
    state.loading = true;
    if (reset) { state.offset = 0; state.items = []; }
    const params = new URLSearchParams();
    params.set('days', String(state.days || 'all'));
    params.set('limit', String(state.limit));
    params.set('offset', String(state.offset));
    params.set('sort', state.sort);
    if (state.project) params.set('project', state.project);
    if (state.category) params.set('category', state.category);
    if (state.pace) params.set('pace', state.pace);
    if (state.q) params.set('q', state.q);
    if (state.matchedOnly) params.set('matched', '1');
    if (state.actionableOnly) params.set('tag', '可落地');
    $('#filterInfo').textContent = '加载中…';
    try {
      const res = await api('/api/articles?' + params.toString());
      state.total = res.total || 0;
      state.items = reset ? (res.items || []) : state.items.concat(res.items || []);
      state.offset = state.items.length;
      if (reset) renderFeed(false);
      else {
        const feed = $('#feed');
        const frag = document.createElement('div');
        frag.innerHTML = (res.items || []).map(cardHtml).join('');
        Array.from(frag.children).forEach(function (el) {
          feed.appendChild(el);
          const it = (res.items || []).find(function (x) { return String(x.id) === el.dataset.id; });
          if (it) bindCard(el, it);
        });
      }
      $('#btnMore').hidden = state.items.length >= state.total;
      const p = state.project ? ((state.meta.projects || []).find(function (x) { return x.id === state.project; }) || {}).name || state.project : '';
      $('#filterInfo').textContent = '共 ' + state.total + ' 条 · 已显示 ' + state.items.length + (p ? ' · 项目：' + p : '') + (state.category ? ' · 分类：' + state.category : '') + (state.pace ? ' · ' + (state.pace === 'fast' ? '快源' : '慢源') : '');
    } catch (e) {
      $('#filterInfo').textContent = '加载失败：' + e.message;
      if (reset) $('#feed').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>';
    } finally {
      state.loading = false;
    }
  }

  function bindControls() {
    document.querySelectorAll('#windowChips button').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('#windowChips button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        state.days = Number(b.dataset.days || 0);
        loadArticles(true);
      };
    });
    document.querySelectorAll('#paceChips button').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('#paceChips button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        state.pace = b.dataset.pace || '';
        loadArticles(true);
      };
    });
    $('#sort').onchange = function () { state.sort = $('#sort').value; loadArticles(true); };
    $('#matchedOnly').onchange = function () { state.matchedOnly = $('#matchedOnly').checked; loadArticles(true); };
    $('#actionableOnly').onchange = function () { state.actionableOnly = $('#actionableOnly').checked; loadArticles(true); };
    $('#autoTr').onchange = function () {
      state.autoTranslate = $('#autoTr').checked;
      localStorage.setItem('frontier:autoTranslate', state.autoTranslate ? '1' : '0');
      loadArticles(true);
    };
    let t = null;
    $('#q').oninput = function () {
      clearTimeout(t);
      t = setTimeout(function () { state.q = $('#q').value.trim(); loadArticles(true); }, 350);
    };
    $('#btnMore').onclick = function () { loadArticles(false); };
    $('#btnRefresh').onclick = async function () {
      const msg = $('#refreshMsg');
      msg.textContent = '已请求刷新，正在后台抓取…';
      try {
        await post('/api/refresh', {});
        const poll = setInterval(async function () {
          try {
            const st = await api('/api/refresh/status');
            const s = st.state || {};
            if (s.running) {
              msg.textContent = '刷新中 ' + (s.current || 0) + '/' + (s.total || 0) + ' 个信源…';
            } else {
              clearInterval(poll);
              msg.textContent = '刷新完成：新增 ' + (s.inserted != null ? s.inserted : '?') + ' 条（抓取 ' + (s.fetched != null ? s.fetched : '?') + '，成功 ' + (s.ok_sources || 0) + '，失败 ' + (s.failed_sources || 0) + '）';
              await init(true);
            }
          } catch (e) { clearInterval(poll); msg.textContent = '刷新状态获取失败：' + e.message; }
        }, 1500);
      } catch (e) { msg.textContent = '刷新失败：' + e.message; }
    };
  }

  async function init(keepFilters) {
    const m = await api('/api/meta');
    state.meta = m;
    try { const h = await api('/api/health'); sourceCount = (h.source_count || 0) + '（成功 ' + (h.sources_ok || 0) + '）'; } catch (e) {}
    renderStats();
    renderProjects();
    renderCats();
    if (!keepFilters) {
      const pj = FR.qs('project'); if (pj) state.project = pj;
    }
    loadArticles(true);
  }

  function boot() {
    $('#autoTr').checked = state.autoTranslate;
    bindControls();
    init(false).catch(function (e) {
      $('#feed').innerHTML = '<div class="empty">初始化失败：' + esc(e.message) + '</div>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
