window.Pages = window.Pages || {};
window.UI = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n, opt = {}) => { const v = +n || 0; const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (v < 0 ? '-' : '') + (opt.noSymbol ? '' : '$') + s; };
  const moneyK = n => { const v = +n || 0; return Math.abs(v) >= 1000 ? '$' + (v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1) + 'k' : '$' + Math.round(v); };
  const lbp = n => (Math.round((+n || 0) * (+S.setting('lbp_rate')) / 1000) * 1000).toLocaleString('en-US') + ' LBP';
  const qty = n => { const v = +n || 0; return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''); };
  const pct = n => ((+n || 0) * 100).toFixed(1) + '%';
  const fdate = d => d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString(I18N.locale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  const fdatetime = d => d ? new Date(d).toLocaleString(I18N.locale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

  const ICONS = {
    dashboard: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
    pos: 'M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM1 2v2h2l3.6 7.6-1.4 2.4A2 2 0 0 0 7 17h12v-2H7.4l1.1-2h7.5a2 2 0 0 0 1.7-1l3.6-6.5A1 1 0 0 0 20.4 4H5.2l-.9-2H1zm16 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    sales: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM8 12h8v2H8v-2zm0 4h8v2H8v-2zm5-7V3.5L18.5 9H13z',
    inventory: 'M20 6h-3V4a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2zM9 4h6v2H9V4z',
    purchases: 'M19 7h-3V6a4 4 0 0 0-8 0v1H5a1 1 0 0 0-1 1v11a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V8a1 1 0 0 0-1-1zm-9-1a2 2 0 0 1 4 0v1h-4V6z',
    partners: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 1.9 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z',
    cash: 'M11.8 10.9c-2.3-.6-3-1.2-3-2.1 0-1.1 1-1.8 2.7-1.8 1.8 0 2.4.8 2.5 2.1h2.2c-.1-1.7-1.1-3.3-3.2-3.8V3h-3v2.2c-1.9.4-3.5 1.7-3.5 3.6 0 2.3 1.9 3.5 4.7 4.1 2.5.6 3 1.5 3 2.4 0 .7-.5 1.8-2.7 1.8-2.1 0-2.9-.9-3-2.1H5.3c.1 2.2 1.8 3.5 3.7 3.9V21h3v-2.2c1.9-.4 3.5-1.5 3.5-3.6 0-2.9-2.5-3.9-4.7-4.3z',
    reports: 'M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z',
    forecast: 'M3.5 18.5l6-6 4 4L22 6.9 20.6 5.5l-7.1 8-4-4L2 17l1.5 1.5z',
    settings: 'M19.1 12.9a7 7 0 0 0 0-1.8l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.5-.9L14.8 3h-4l-.4 2.5a7 7 0 0 0-1.5.9l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 1.8l-2 1.6 2 3.4 2.4-1c.5.4 1 .7 1.5.9l.4 2.5h4l.4-2.5c.5-.2 1-.5 1.5-.9l2.4 1 2-3.4-2.1-1.6zM12.8 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
    guide: 'M11 18h2v-2h-2v2zm1-16a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-14a4 4 0 0 0-4 4h2a2 2 0 1 1 4 0c0 2-3 1.8-3 5h2c0-2.3 3-2.5 3-5a4 4 0 0 0-4-4z',
    search: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z', download: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z', upload: 'M5 20h14v-2H5v2zm4-4h6v-6h4l-7-7-7 7h4v6z',
    print: 'M19 8H5a3 3 0 0 0-3 3v6h4v4h12v-4h4v-6a3 3 0 0 0-3-3zm-3 11H8v-5h8v5zm3-7a1 1 0 1 1 0-2 1 1 0 0 1 0 2zM18 3H6v4h12V3z',
    lock: 'M18 8h-1V6A5 5 0 0 0 7 6v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zM9 6a3 3 0 0 1 6 0v2H9V6z',
    trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z', x: 'M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
    pdf: 'M20 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-8.5 7.5c0 .8-.7 1.5-1.5 1.5H9v2H7.5V7H10c.8 0 1.5.7 1.5 1.5v1zm5 2c0 .8-.7 1.5-1.5 1.5h-2.5V7H15c.8 0 1.5.7 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14a2 2 0 0 0 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z',
    wa: 'M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5 2.5 1 3 .8 3.6.8.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2z',
    book: 'M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
    sync: 'M12 4V1L8 5l4 4V6a6 6 0 0 1 5.2 9l1.5 1.4A8 8 0 0 0 12 4zm0 14a6 6 0 0 1-5.2-9L5.3 7.6A8 8 0 0 0 12 20v3l4-4-4-4v3z',
    audit: 'M13 3a9 9 0 0 0-9 9H1l3.9 3.9.1.1L9 12H6a7 7 0 1 1 2.1 5l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8H12z'
  };
  const icon = n => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`;

  function toast(msg, type = '') {
    let box = document.querySelector('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.remove(), type === 'err' ? 5000 : 2800);
  }
  function modal({ title, body, wide, actions = [], onMount }) {
    const ov = document.createElement('div'); ov.className = 'overlay';
    ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog"><div class="modal-h"><h2>${esc(title)}</h2><button class="btn ghost sm" data-x>${icon('x')}</button></div>
      <div class="modal-b">${body}</div><div class="modal-f"></div></div>`;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.querySelector('[data-x]').onclick = close;
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    const f = ov.querySelector('.modal-f');
    if (!actions.length) f.remove();
    actions.forEach(a => {
      const b = document.createElement('button'); b.className = 'btn ' + (a.cls || ''); b.innerHTML = a.label;
      b.onclick = async () => { try { const r = await a.onClick(ov, close); if (r !== false) close(); } catch (e) { const m = ov.querySelector('.err-msg'); if (m) m.textContent = e.message; else toast(e.message, 'err'); } };
      f.appendChild(b);
    });
    document.body.appendChild(ov);
    const first = ov.querySelector('input,select,textarea'); if (first && !document.documentElement.classList.contains('touch')) setTimeout(() => first.focus(), 30);
    if (onMount) onMount(ov, close);
    return { el: ov, close };
  }
  function confirmBox(title, text, okLabel = 'Confirm', danger) {
    return new Promise(res => modal({ title, body: `<p>${esc(text)}</p>`, actions: [{ label: 'Cancel', onClick: () => res(false) }, { label: okLabel, cls: danger ? 'danger' : 'primary', onClick: () => res(true) }] }));
  }
  const formData = el => { const o = {}; el.querySelectorAll('[name]').forEach(i => { o[i.name] = i.type === 'checkbox' ? i.checked : i.value; }); return o; };
  const badge = (text, cls) => `<span class="badge ${cls}">${esc(text)}</span>`;
  function stockBadge(p) {
    if (p.qty <= 0) return badge('Out of stock', 'bad');
    if (p.qty <= p.min_stock) return badge('Low stock', 'warn');
    return badge('In stock', 'good');
  }

  function imageToDataUrl(f) {
    return new Promise((res, rej) => {
      const ext = f.name.split('.').pop().toLowerCase(); const type = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/' + ext;
      const url = URL.createObjectURL(new Blob([f.bytes], { type })); const img = new Image();
      img.onload = () => { const max = 400, k = Math.min(1, max / Math.max(img.width || max, img.height || max)); const c = document.createElement('canvas'); c.width = Math.round((img.width || max) * k); c.height = Math.round((img.height || max) * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/png')); };
      img.onerror = () => rej(new Error('Could not read this image.')); img.src = url;
    });
  }
  /* ---------- product images ---------- */
  function mimeOf(name) { const e = String(name).split('.').pop().toLowerCase(); return e === 'svg' ? 'image/svg+xml' : e === 'jpg' || e === 'jpeg' ? 'image/jpeg' : 'image/' + e; }
  // resize any picture to max 800px JPEG; returns { bytes, dataUrl }
  function shrinkImage(bytes, name, max = 800) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(name || 'x.png') })); const img = new Image();
      img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        const dataUrl = c.toDataURL('image/jpeg', 0.86); const bin = atob(dataUrl.split(',')[1]); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); res({ bytes: out, dataUrl }); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read this image.')); }; img.src = url;
    });
  }
  async function storeProductImage(productId, bytes, name) {
    const s = await shrinkImage(bytes, name);
    if (window.desktop) { const file = D(await window.desktop.saveImage(productId + '.jpg', s.bytes)); return 'img:' + file + '?v=' + Date.now().toString(36); }
    return s.dataUrl; // browser preview keeps it inside the database
  }
  function imgSrc(ref) {
    if (!ref) return '';
    if (ref.startsWith('data:')) return ref;
    if (ref.startsWith('img:') && window.desktop && window.desktop.imgUrl) return window.desktop.imgUrl(ref.slice(4).split('?')[0]);
    if (ref.startsWith('img:') && window.APPINFO) return 'file:///' + encodeURI((APPINFO.imgDir.replace(/\\/g, '/') + '/' + ref.slice(4)).replace(/^\/+/, ''));
    return '';
  }
  const thumb = (p, size = 38) => p.image ? `<img class="thumb" src="${esc(imgSrc(p.image))}" style="width:${size}px;height:${size}px" alt="" loading="lazy">` : `<span class="thumb ph" style="width:${size}px;height:${size}px">▢</span>`;
  const logoMark = () => `<img src="${S.setting('logo') || BRAND.mark}" alt="" class="logo-img">`;
  const docLogo = () => S.setting('logo') ? `<img src="${S.setting('logo')}" alt="" style="max-height:64px;max-width:180px;margin-bottom:6px;display:block">` : `<img src="${BRAND.horizontal}" alt="" style="height:54px;margin-bottom:8px;display:block">`;
  // desktop calls return { error } on failure: turn that into a visible message
  function D(r) { if (r && typeof r === 'object' && !(r instanceof Uint8Array) && r.error) throw new Error(I18N.tr('Could not complete this:') + ' ' + r.error); return r; }
  /* ---------- export ---------- */
  async function saveBytes(name, bytes, filters, mime) {
    if (window.desktop) { const p = D(await window.desktop.saveFile(name, bytes, filters)); if (p) toast('Saved to ' + p, 'ok'); return p; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return name;
  }
  async function exportExcel(name, sheets) {
    // sheets: [{name, rows:[[..],[..]]}]
    const wb = XLSX.utils.book_new();
    sheets.forEach(s => { const ws = XLSX.utils.aoa_to_sheet(s.rows); ws['!cols'] = (s.rows[0] || []).map((_, i) => ({ wch: Math.min(48, Math.max(10, ...s.rows.map(r => String(r[i] == null ? '' : r[i]).length + 2))) })); XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); });
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return saveBytes(name + '.xlsx', new Uint8Array(out), [{ name: 'Excel', extensions: ['xlsx'] }], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  async function openFile(accept, filters) {
    if (window.desktop) return D(await window.desktop.openFile(filters));
    return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = async () => { const f = i.files[0]; if (!f) return res(null); res({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); }; i.click(); });
  }
  const PRINT_CSS = `body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#191f2a;margin:0;font-size:13px}table{width:100%;border-collapse:collapse}th,td{padding:7px 8px;text-align:start}
    th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#5b6678;border-bottom:2px solid #191f2a}td{border-bottom:1px solid #e3e8ef}.num{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
    .doc{padding:28px 34px}.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #31A9DC;padding-bottom:16px;margin-bottom:18px}
    .brand{font-size:22px;font-weight:700;color:#252525}.muted{color:#5b6678}.title{font-size:20px;font-weight:700;color:#1679B4;text-align:end}
    .meta{display:flex;justify-content:space-between;margin:14px 0 18px;gap:20px}.box{background:#f3f6fa;border-radius:8px;padding:10px 14px;min-width:220px}
    .tot{margin-inline-start:auto;width:300px;margin-top:12px}.tot td{border:0;padding:4px 8px}.tot .g td{font-size:16px;font-weight:700;border-top:2px solid #191f2a}
    .foot{margin-top:34px;padding-top:12px;border-top:1px solid #e3e8ef;text-align:center;color:#5b6678;font-size:12px}
    .stamp{display:inline-block;border:2px solid #c43c3c;color:#c43c3c;padding:4px 12px;font-weight:700;transform:rotate(-6deg);margin-top:6px}
    tr.h1 td{font-weight:700;background:#f3f6fa;text-transform:uppercase;font-size:12px}tr.l2 td:first-child{padding-inline-start:24px}tr.l3 td:first-child{padding-inline-start:40px;color:#5b6678}
    tr.total td,tr.grand td{font-weight:700;border-top:2px solid #191f2a}
    .thermal{width:76mm;padding:4mm;font-size:11px}.thermal table td,.thermal table th{padding:3px 2px}.thermal .c{text-align:center}`;
  const wrapDoc = (inner, title) => I18N.translateHtml(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body>${inner}</body></html>`);
  async function savePdf(name, html, opts = {}) {
    if (window.desktop) { if (!opts.auto) toast(I18N.tr('Preparing PDF…')); const p = D(await window.desktop.savePdf(name + '.pdf', html, opts.sub, opts.auto, opts.bleed)); if (p && !opts.auto) toast('Saved to ' + p, 'ok'); return p; }
    printHtml(html); return null;
  }
  async function printHtml(html) {
    if (window.desktop) return D(await window.desktop.printHtml(html));
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    setTimeout(() => { f.contentWindow.print(); setTimeout(() => f.remove(), 1000); }, 200);
  }

  function retNotes(s) { const r = String(s.notes || '').split('\n').filter(l => l.startsWith('Returned ')); return r.length ? `<div style="font-size:11px;margin-top:8px;color:#555">${r.map(esc).join('<br>')}</div>` : ''; }
  function receiptHtml(s, format = 'a4') {
    const st = k => esc(S.setting(k)); const showL = S.setting('show_lbp') === '1';
    const isQ = s.status === 'quote' || s.status === 'quote_cancelled'; const dead = s.status === 'cancelled' || s.status === 'quote_cancelled';
    const due = isQ ? 0 : S.r2(s.total - s.paid);
    if (format === 'thermal') {
      return wrapDoc(`<div class="thermal"><div class="c"><img src="${S.setting('logo') || BRAND.mark}" style="max-height:44px;max-width:120px"><br><b style="font-size:14px">${st('store_name')}</b><br>${st('store_address')}<br>${st('store_phone')}</div><hr>
        <div>${isQ ? 'Quotation' : 'Receipt'}: <b>${esc(s.number)}</b><br>Date: ${fdatetime(s.created_at)}<br>Customer: ${esc(s.customer)}<br>Cashier: ${esc(s.cashier || '')}</div><hr>
        <table>${s.items.map(i => `<tr><td colspan="3">${esc(i.name)}</td></tr><tr><td>${qty(i.qty)} x ${money(i.price)}</td><td></td><td class="num">${money(i.qty * i.price)}</td></tr>`).join('')}</table><hr>
        <table><tr><td>Subtotal</td><td class="num">${money(s.subtotal)}</td></tr>${s.discount ? `<tr><td>Discount</td><td class="num">-${money(s.discount)}</td></tr>` : ''}${s.tax ? `<tr><td>VAT</td><td class="num">${money(s.tax)}</td></tr>` : ''}
        <tr><td><b>TOTAL</b></td><td class="num"><b>${money(s.total)}</b></td></tr>${showL ? `<tr><td></td><td class="num">${lbp(s.total)}</td></tr>` : ''}
        ${isQ ? '' : `<tr><td>Paid (${esc(s.payment_method)})</td><td class="num">${money(s.paid)}</td></tr>`}${due > 0 ? `<tr><td>Balance due</td><td class="num">${money(due)}</td></tr>` : ''}${due < -0.005 ? `<tr><td>Credit</td><td class="num">${money(-due)}</td></tr>` : ''}</table>${retNotes(s)}<hr>
        <div class="c">${st('receipt_footer')}</div>${dead ? '<div class="c"><span class="stamp">CANCELLED</span></div>' : ''}</div>`, s.number);
    }
    return wrapDoc(`<div class="doc"><div class="head"><div>${docLogo()}<div class="brand">${st('store_name')}</div><div class="muted">${st('store_tagline')}</div><div class="muted">${st('store_address')} · ${st('store_phone')}</div></div>
      <div><div class="title">${isQ ? 'QUOTATION' : due > 0 ? 'INVOICE' : 'SALES RECEIPT'}</div><div class="muted" style="text-align:end">${esc(s.number)}<br>${fdate(s.date)}</div>${dead ? '<div class="stamp">CANCELLED</div>' : ''}</div></div>
      <div class="meta"><div class="box"><div class="muted" style="font-size:11px;text-transform:uppercase">Bill to</div><b>${esc(s.customer)}</b><br>${esc(s.customer_phone || '')}<br>${esc(s.customer_address || '')}</div>
      <div class="box"><div class="muted" style="font-size:11px;text-transform:uppercase">Payment</div>${esc((s.payment_method || '').replace(/^./, c => c.toUpperCase()))}<br>Served by ${esc(s.cashier || '')}</div></div>
      <table><thead><tr><th>#</th><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead><tbody>
      ${s.items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}</td><td class="num">${qty(i.qty)}</td><td class="num">${money(i.price)}</td><td class="num">${money(i.qty * i.price)}</td></tr>`).join('')}</tbody></table>
      <table class="tot"><tr><td>Subtotal</td><td class="num">${money(s.subtotal)}</td></tr>${s.discount ? `<tr><td>Discount</td><td class="num">-${money(s.discount)}</td></tr>` : ''}${s.tax ? `<tr><td>VAT</td><td class="num">${money(s.tax)}</td></tr>` : ''}
      <tr class="g"><td>Total</td><td class="num">${money(s.total)}</td></tr>${showL ? `<tr><td class="muted">Total in LBP</td><td class="num muted">${lbp(s.total)}</td></tr>` : ''}
      ${isQ ? '' : `<tr><td>Paid</td><td class="num">${money(s.paid)}</td></tr>`}${due > 0 ? `<tr><td><b>Balance due</b></td><td class="num"><b>${money(due)}</b></td></tr>` : ''}${due < -0.005 ? `<tr><td>Credit to customer</td><td class="num">${money(-due)}</td></tr>` : ''}</table>
      ${retNotes(s)}
      ${showL ? `<div class="muted" style="font-size:11px;margin-top:6px;text-align:end">Exchange rate: 1 USD = ${(+S.setting('lbp_rate')).toLocaleString()} LBP</div>` : ''}
      <div class="foot">${st('receipt_footer')}</div></div>`, s.number);
  }

  /* ---------- charts (SVG, no dependencies) ---------- */
  function niceMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return ([1, 1.2, 1.6, 2, 2.4, 3.2, 4, 5, 6, 8, 10].find(s => n <= s)) * p; }
  // Grouped bar chart. series: [{name,color,values}], labels:[...]
  function barChart(el, { labels, series, height = 240, fmt = money, hatchLast }) {
    const W = el.clientWidth || 600, H = height, padL = 52, padB = 26, padT = 10;
    const all = series.flatMap(s => s.values); const max = niceMax(Math.max(0, ...all)); const min = Math.min(0, ...all) < 0 ? -niceMax(-Math.min(...all)) : 0;
    const y = v => padT + (H - padT - padB) * (1 - (v - min) / (max - min));
    const gw = (W - padL) / labels.length; const bw = Math.min(28, (gw - 14) / series.length - 2);
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = min + (max - min) * i / 4; g += `<line class="gridl" x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${moneyK(v)}</text>`; }
    let bars = '';
    labels.forEach((l, i) => {
      const x0 = padL + gw * i + (gw - (bw + 2) * series.length) / 2;
      series.forEach((s, k) => {
        const v = s.values[i]; const yy = y(Math.max(v, 0)), h = Math.abs(y(v) - y(0)); const x = x0 + k * (bw + 2);
        const hatch = hatchLast && i === labels.length - 1;
        bars += `<path d="${roundedBar(x, yy, bw, Math.max(h, 1), v >= 0)}" fill="${hatch ? `url(#hatch${k})` : s.color}" stroke="${hatch ? s.color : 'none'}" stroke-width="1"/>`;
      });
      g += `<text x="${padL + gw * i + gw / 2}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`;
      bars += `<rect x="${padL + gw * i}" y="${padT}" width="${gw}" height="${H - padT - padB}" fill="transparent" data-i="${i}"/>`;
    });
    const defs = series.map((s, k) => `<pattern id="hatch${k}" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${s.color}" opacity=".25"/><line x1="0" y1="0" x2="0" y2="6" stroke="${s.color}" stroke-width="3"/></pattern>`).join('');
    el.innerHTML = `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}${hatchLast ? '<span class="muted">Hatched = month in progress</span>' : ''}</div>
      <svg viewBox="0 0 ${W} ${H}" height="${H}"><defs>${defs}</defs><g class="axis">${g}</g><line x1="${padL}" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="#b8c2d0"/>${bars}</svg><div class="tip hidden"></div>`;
    hover(el, labels, series, fmt);
  }
  function roundedBar(x, y, w, h, up) { const r = Math.min(4, w / 2, h); return up ? `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z` : `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`; }
  function lineChart(el, { labels, series, height = 220, fmt = money }) {
    const W = el.clientWidth || 600, H = height, padL = 52, padB = 26, padT = 10;
    const max = niceMax(Math.max(1, ...series.flatMap(s => s.values)));
    const x = i => padL + (W - padL - 8) * (labels.length === 1 ? .5 : i / (labels.length - 1)); const y = v => padT + (H - padT - padB) * (1 - v / max);
    let g = ''; for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line class="gridl" x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${moneyK(v)}</text>`; }
    const step = Math.ceil(labels.length / 8); labels.forEach((l, i) => { if ((labels.length - 1 - i) % step === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`; });
    const paths = series.map(s => { const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''); return `<path d="${d}L${x(s.values.length - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="${s.color}" opacity=".08"/><path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`; }).join('');
    const hits = labels.map((_, i) => `<rect x="${x(i) - (W - padL) / labels.length / 2}" y="${padT}" width="${(W - padL) / labels.length}" height="${H - padT - padB}" fill="transparent" data-i="${i}"/>`).join('');
    el.innerHTML = `${series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}
      <svg viewBox="0 0 ${W} ${H}" height="${H}"><g class="axis">${g}</g>${paths}<line class="xh hidden" y1="${padT}" y2="${H - padB}" stroke="#8a94a6" stroke-dasharray="3 3"/>${hits}</svg><div class="tip hidden"></div>`;
    hover(el, labels, series, fmt, x);
  }
  function hover(el, labels, series, fmt, xf) {
    const tip = el.querySelector('.tip'), svg = el.querySelector('svg'), xh = el.querySelector('.xh');
    svg.querySelectorAll('[data-i]').forEach(r => {
      r.addEventListener('mousemove', e => {
        const i = +r.dataset.i; const rect = el.getBoundingClientRect();
        tip.innerHTML = `<b>${esc(labels[i])}</b>` + series.map(s => `<div><span class="swatch" style="background:${s.color}"></span>${esc(s.name)}: ${fmt(s.values[i])}</div>`).join('');
        tip.style.left = (e.clientX - rect.left) + 'px'; tip.style.top = (e.clientY - rect.top) + 'px'; tip.classList.remove('hidden');
        if (xh && xf) { xh.setAttribute('x1', xf(i)); xh.setAttribute('x2', xf(i)); xh.classList.remove('hidden'); }
      });
      r.addEventListener('mouseleave', () => { tip.classList.add('hidden'); if (xh) xh.classList.add('hidden'); });
    });
  }
  function hbars(rows, fmt = money, color) { const max = Math.max(1, ...rows.map(r => r.value)); return rows.map(r => `<div class="bar-row" title="${esc(r.label)}: ${fmt(r.value)}"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.label)}</div><div class="track"><div class="fill" style="width:${(r.value / max * 100).toFixed(1)}%;${color ? 'background:' + color : ''}"></div></div><div class="num">${fmt(r.value)}</div></div>`).join(''); }

  return { D, shrinkImage, storeProductImage, imgSrc, thumb, mimeOf, imageToDataUrl, logoMark, docLogo, esc, money, moneyK, lbp, qty, pct, fdate, fdatetime, icon, toast, modal, confirmBox, formData, badge, stockBadge, exportExcel, saveBytes, openFile, savePdf, printHtml, wrapDoc, receiptHtml, barChart, lineChart, hbars };
})();
