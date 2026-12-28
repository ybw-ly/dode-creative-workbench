/* Generic share-card modal for intel sites (no dependencies, Canvas 2D).
 * Usage: ShareCard.open({ site, accent, badge, title, original, summary, source, time, tags, url, note })
 */
(function () {
  'use strict';
  if (window.ShareCard) return;
  const W = 1080, H = 1440;
  let modal = null, current = null, lastCanvas = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function wrapLines(ctx, text, maxWidth, maxLines) {
    const out = [];
    const paragraphs = String(text || '').replace(/\r/g, '').split(/\n+/).filter(x => x.trim());
    for (const para of paragraphs) {
      let line = '';
      for (const ch of Array.from(para.trim())) {
        if (ctx.measureText(line + ch).width > maxWidth && line) {
          out.push(line);
          line = ch;
          if (maxLines && out.length >= maxLines) break;
        } else {
          line += ch;
        }
      }
      if (maxLines && out.length >= maxLines) break;
      if (line) out.push(line);
      if (maxLines && out.length >= maxLines) break;
    }
    if (maxLines && out.length > maxLines) out.length = maxLines;
    if (maxLines && out.length === maxLines) {
      // ellipsis on last line if needed
      const last = out[maxLines - 1];
      if (last && ctx.measureText(last + '…').width > maxWidth) {
        let s = last;
        while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
        out[maxLines - 1] = s + '…';
      }
    }
    return out;
  }
  function drawWrapped(ctx, lines, x, y, lineHeight) {
    let yy = y;
    for (const ln of lines) { ctx.fillText(ln, x, yy); yy += lineHeight; }
    return yy;
  }
  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function fmtTime(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v).slice(0, 16);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function hexToRgba(hex, a) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
    if (!m) return `rgba(90,180,255,${a})`;
    return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
  }

  function drawCard(data) {
    const accent = data.accent || '#4da3ff';
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    // background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0a111e'); bg.addColorStop(0.55, '#0e1829'); bg.addColorStop(1, '#0a101b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.88, 90, 10, W * 0.88, 90, 620);
    glow.addColorStop(0, hexToRgba(accent, 0.24)); glow.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 720);
    // border
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
    roundRect(ctx, 26, 26, W - 52, H - 52, 34); ctx.stroke();
    // top accent bar
    ctx.fillStyle = accent; roundRect(ctx, 72, 74, 12, 64, 6); ctx.fill();

    const padX = 86, contentW = W - padX * 2;
    let y = 86;
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    ctx.font = '700 34px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(String(data.site || '情报卡片'), padX + 30, y);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '600 20px "Microsoft YaHei", "PingFang SC", sans-serif';
    const stamp = data.stamp || 'INTELLIGENCE CARD · SHARE';
    ctx.fillText(stamp, padX + 30, y + 44);
    const timeText = fmtTime(data.time);
    if (timeText) {
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,0.64)';
      ctx.font = '500 24px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(timeText, W - padX, y + 4);
      ctx.textAlign = 'left';
    }
    y += 108;

    if (data.badge) {
      ctx.font = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
      const bw = Math.min(contentW, ctx.measureText(data.badge).width + 42);
      ctx.fillStyle = hexToRgba(accent, 0.16);
      roundRect(ctx, padX, y, bw, 48, 14); ctx.fill();
      ctx.strokeStyle = hexToRgba(accent, 0.5); ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = accent; ctx.fillText(data.badge, padX + 21, y + 10);
      y += 70;
    }

    // title
    ctx.fillStyle = '#f4f7fc';
    ctx.font = '700 54px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
    const titleLines = wrapLines(ctx, data.title || '（无标题）', contentW, 4);
    y = drawWrapped(ctx, titleLines, padX, y, 72);

    if (data.original && data.original !== data.title) {
      y += 6;
      ctx.fillStyle = 'rgba(255,255,255,0.46)';
      ctx.font = '400 27px "Microsoft YaHei", "PingFang SC", sans-serif';
      const origLines = wrapLines(ctx, data.original, contentW, 2);
      y = drawWrapped(ctx, origLines, padX, y, 40);
    }
    y += 26;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke();
    y += 34;

    // summary
    const summary = String(data.summary || '').trim();
    if (summary) {
      ctx.fillStyle = 'rgba(238,244,255,0.9)';
      ctx.font = '400 34px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
      const maxLines = Math.max(4, Math.min(13, Math.floor((H - 300 - y) / 56)));
      const sumLines = wrapLines(ctx, summary, contentW, maxLines);
      y = drawWrapped(ctx, sumLines, padX, y, 56);
      y += 22;
    }

    // tags
    const tags = Array.isArray(data.tags) ? data.tags.filter(Boolean).slice(0, 5) : [];
    if (tags.length && y < H - 300) {
      ctx.font = '500 23px "Microsoft YaHei", "PingFang SC", sans-serif';
      let tx = padX;
      for (const t of tags) {
        const label = '#' + String(t).slice(0, 16);
        const w = ctx.measureText(label).width + 26;
        if (tx + w > W - padX) break;
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        roundRect(ctx, tx, y, w, 42, 12); ctx.fill();
        ctx.fillStyle = 'rgba(200,220,245,0.86)';
        ctx.fillText(label, tx + 13, y + 8);
        tx += w + 10;
      }
    }

    // footer
    const fy = H - 148;
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(padX, fy - 22); ctx.lineTo(W - padX, fy - 22); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 25px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText((data.source || data.site || '').slice(0, 30), padX, fy);
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.font = '400 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    const host = hostOf(data.url);
    if (host) { ctx.textAlign = 'right'; ctx.fillText(host, W - padX, fy + 3); ctx.textAlign = 'left'; }
    const urlText = String(data.url || '').slice(0, 120);
    if (urlText) {
      ctx.fillStyle = hexToRgba(accent, 0.85);
      ctx.font = '400 19px Consolas, "Microsoft YaHei", monospace';
      let u = urlText;
      while (u.length > 8 && ctx.measureText(u).width > contentW) u = u.slice(0, -4);
      ctx.fillText(u + (u !== urlText ? '…' : ''), padX, fy + 38);
    }
    const note = data.note || '机器翻译 / 摘要仅供参考，请以原文为准';
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = '400 18px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(note.slice(0, 46), padX, fy + 70);
    return canvas;
  }

  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'sc-share-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(3,7,14,.78);backdrop-filter:blur(8px);font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;';
    modal.innerHTML = `
      <div style="width:min(560px,96vw);max-height:94vh;display:flex;flex-direction:column;background:#101a2b;border:1px solid rgba(255,255,255,.16);border-radius:18px;box-shadow:0 30px 90px rgba(0,0,0,.65);overflow:hidden;color:#e9eef8;">
        <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.1);">
          <strong style="font-size:15px;">分享卡片</strong>
          <span id="sc-share-status" style="font-size:12px;color:#8fa3be;margin-left:4px;"></span>
          <button type="button" id="sc-share-close" aria-label="关闭" style="margin-left:auto;width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:transparent;color:#cbd6e8;font-size:18px;cursor:pointer;">×</button>
        </div>
        <div style="padding:14px 16px;overflow:auto;display:flex;justify-content:center;background:#0a111e;">
          <canvas id="sc-share-canvas" width="${W}" height="${H}" style="width:auto;max-width:100%;height:auto;max-height:64vh;border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.5);"></canvas>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;padding:12px 16px;border-top:1px solid rgba(255,255,255,.1);justify-content:flex-end;">
          <button type="button" id="sc-share-copy" style="height:36px;padding:0 14px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e9eef8;cursor:pointer;font-size:13px;">复制文字</button>
          <button type="button" id="sc-share-native" style="height:36px;padding:0 14px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e9eef8;cursor:pointer;font-size:13px;display:none;">系统分享</button>
          <button type="button" id="sc-share-download" style="height:36px;padding:0 18px;border-radius:9px;border:0;background:#3b82f6;color:#fff;font-weight:600;cursor:pointer;font-size:13px;">下载 PNG</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    modal.querySelector('#sc-share-close').addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal && modal.style.display !== 'none') close(); });
    modal.querySelector('#sc-share-download').addEventListener('click', downloadPng);
    modal.querySelector('#sc-share-copy').addEventListener('click', copyText);
    modal.querySelector('#sc-share-native').addEventListener('click', nativeShare);
    return modal;
  }

  function status(msg, isErr) {
    const el = modal && modal.querySelector('#sc-share-status');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isErr ? '#fca5a5' : '#8fa3be';
  }
  function safeName(s) {
    return String(s || 'card').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 42).replace(/\s+/g, '_') || 'card';
  }
  function downloadPng() {
    if (!lastCanvas) return;
    lastCanvas.toBlob(blob => {
      if (!blob) { status('导出失败', true); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = safeName((current && current.site) + '-' + (current && current.title)) + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      status('已生成 PNG');
    }, 'image/png');
  }
  function shareText() {
    if (!current) return '';
    const lines = [];
    if (current.title) lines.push(current.title);
    if (current.summary && current.summary !== current.title) lines.push(current.summary);
    if (current.source || current.time) lines.push([current.source, fmtTime(current.time)].filter(Boolean).join(' · '));
    if (current.url) lines.push(current.url);
    lines.push('—— ' + (current.site || '情报卡片'));
    return lines.join('\n');
  }
  function copyText() {
    const text = shareText();
    const done = ok => status(ok ? '已复制文字' : '复制失败，请手动复制', !ok);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => done(true)).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); done(ok);
    } catch (e) { done(false); }
  }
  function nativeShare() {
    if (!lastCanvas || !navigator.canShare) return;
    lastCanvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], safeName(current && current.title) + '.png', { type: 'image/png' });
      if (!navigator.canShare({ files: [file] })) { status('当前浏览器不支持文件分享', true); return; }
      navigator.share({ files: [file], title: (current && current.title) || '情报卡片', text: shareText() })
        .then(() => status('已调用系统分享')).catch(err => { if (err && err.name !== 'AbortError') status('分享取消或失败', true); });
    }, 'image/png');
  }
  function close() { if (modal) modal.style.display = 'none'; }

  function open(data) {
    current = Object.assign({ site: '情报卡片', accent: '#4da3ff' }, data || {});
    ensureModal();
    modal.style.display = 'flex';
    status('正在生成卡片…');
    try {
      const canvas = drawCard(current);
      lastCanvas = canvas;
      const preview = modal.querySelector('#sc-share-canvas');
      const ctx = preview.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(canvas, 0, 0);
      const nativeBtn = modal.querySelector('#sc-share-native');
      nativeBtn.style.display = (navigator.canShare && navigator.share) ? '' : 'none';
      status('');
    } catch (e) {
      status('卡片生成失败：' + (e && e.message ? e.message : e), true);
    }
  }

  window.ShareCard = { open, close };
})();
