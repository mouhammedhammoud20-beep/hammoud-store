/* iPhone / web layer. The PC version talks to Windows through `window.desktop` (Electron) and the tablet through Android.
   Here the same `window.desktop` is provided by the browser: encrypted data in IndexedDB, Google Drive sync over HTTPS
   (sign-in through Google's own page), PDFs made in the page and shared through the iPhone share sheet. */
(function () {
  if (window.desktop) return;
  const CFG = window.HSM_CONFIG || {};
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const bin = atob(s || ''); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const clean = n => String(n).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_').slice(0, 120);
  const ok = async p => { try { return await p; } catch (e) { log('error ' + (e && e.message)); return { error: (e && e.message) || String(e) }; } };
  const tr = s => (window.I18N ? I18N.tr(s) : s);
  const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', txt: 'text/plain' };
  const mimeFor = n => MIME[String(n).split('.').pop().toLowerCase()] || 'application/octet-stream';

  /* ---------- Google sign-in: the token comes back in the address after Google's page ---------- */
  const T_KEY = 'hsm_gtoken', SYNC_ON = 'hsm_sync_on';
  (function takeToken() {
    const h = location.hash;
    if (!/(^#|&)(access_token|error)=/.test(h)) return;
    const p = new URLSearchParams(h.slice(1));
    if (p.get('access_token')) localStorage.setItem(T_KEY, JSON.stringify({ t: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000 }));
    else sessionStorage.setItem('hsm_auth_error', p.get('error') || 'error');
    let back = '#/dashboard'; try { back = atob(p.get('state') || '') || back; } catch (_) { }
    history.replaceState(null, '', location.pathname + back);
  })();
  const tokenNow = () => { try { const o = JSON.parse(localStorage.getItem(T_KEY) || 'null'); return o && o.exp - Date.now() > 120e3 ? o.t : null; } catch (_) { return null; } };
  function signInUrl(prompt) {
    const q = new URLSearchParams({ client_id: CFG.googleClientId || '', redirect_uri: location.origin + location.pathname, response_type: 'token',
      scope: 'https://www.googleapis.com/auth/drive', include_granted_scopes: 'true', state: btoa(location.hash || '#/dashboard') });
    if (prompt) q.set('prompt', prompt);
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
  }
  // after an hour the sign-in runs out: on opening the app, renew it quietly (Google's page flashes for a moment)
  if (localStorage.getItem(SYNC_ON) === '1' && !tokenNow() && !sessionStorage.getItem('hsm_silent_tried') && navigator.onLine && CFG.googleClientId) {
    sessionStorage.setItem('hsm_silent_tried', '1'); location.replace(signInUrl('none')); return;
  }
  async function auth(interactive) {
    const t = tokenNow(); if (t) return t;
    if (!CFG.googleClientId) throw new Error('Google sign-in is not set up for this website yet.');
    if (!interactive) throw new Error(tr('Google sign-in needed. Open Settings → Online sync and tap Sync now.'));
    try { if (window.DB) await DB.saveNow(); } catch (_) { }
    location.assign(signInUrl(sessionStorage.getItem('hsm_auth_error') ? 'consent' : ''));
    return new Promise(() => { }); // the page is leaving
  }

  /* ---------- storage: IndexedDB, the shop data encrypted with a key the browser keeps and cannot export ---------- */
  let dbp = null;
  function idb() {
    if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open('hammoud_phone', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('images'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return dbp;
  }
  async function op(store, mode, fn) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); }
  const get = (s, k) => op(s, 'readonly', st => st.get(k)), put = (s, k, v) => op(s, 'readwrite', st => st.put(v, k)), del = (s, k) => op(s, 'readwrite', st => st.delete(k)), keys = s => op(s, 'readonly', st => st.getAllKeys());
  async function key() {
    let k = await get('kv', 'key'); if (k) return k;
    k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await put('kv', 'key', k); return k;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

  /* ---------- logs ---------- */
  function log(msg) { try { const l = JSON.parse(localStorage.getItem('hsm_log') || '[]'); l.push(new Date().toISOString() + ' ' + String(msg).slice(0, 400)); localStorage.setItem('hsm_log', JSON.stringify(l.slice(-200))); } catch (_) { } }

  /* ---------- sharing: iPhone only allows the share sheet right after a tap, so a ready file gets its own button ---------- */
  function shareSheet(file, text, title, extra) {
    return new Promise(res => {
      const canFiles = navigator.canShare && navigator.canShare({ files: [file] });
      const url = URL.createObjectURL(file);
      UI.modal({ title: title || tr('File ready'), body: `<p style="margin:0 0 8px">${UI.esc(file.name)}</p><p class="muted small">${UI.esc(extra || (canFiles ? tr('Tap Share, then choose WhatsApp, Mail, Save to Files or Print.') : tr('Tap Download to save the file.')))}</p>`,
        actions: [{ label: tr('Close'), onClick: () => { } },
          ...(canFiles ? [{ label: tr('Share'), cls: 'primary', onClick: async () => { try { await navigator.share(Object.assign({ files: [file] }, text ? { text } : {})); } catch (_) { } } }]
            : [{ label: tr('Download'), cls: 'primary', onClick: () => { const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); } }])] });
      res(true); // the window stays open until the person taps; the caller does not wait for it
    });
  }

  /* ---------- PDF: the document is drawn in a hidden frame and turned into PDF pages (Arabic stays correctly shaped) ---------- */
  async function htmlToPdf(html, name) {
    const thermal = /class=["']thermal/.test(html), w = thermal ? 302 : 794;
    const f = document.createElement('iframe');
    f.style.cssText = `position:fixed;left:-10000px;top:0;width:${w}px;height:1123px;border:0;background:#fff`;
    document.body.appendChild(f);
    try {
      await new Promise(r => { f.onload = r; f.srcdoc = html; });
      const d = f.contentDocument;
      await Promise.all([...d.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
      if (d.fonts && d.fonts.ready) await d.fonts.ready;
      const sheets = thermal ? [] : [...d.querySelectorAll('section.page')];
      if (sheets.length) {
        // Multi-page documents (the catalog): draw one A4 page at a time, so no picture gets bigger than an iPhone allows
        const st = d.createElement('style'); st.textContent = 'body{padding:0!important;background:#fff!important}.page{margin:0!important;box-shadow:none!important}'; d.head.appendChild(st);
        f.style.height = '1123px';
        const { jsPDF } = window.jspdf; const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
        for (let i = 0; i < sheets.length; i++) {
          if (sheets.length > 3 && i % 4 === 0 && window.UI) UI.toast(tr('Preparing PDF…') + ` ${i + 1}/${sheets.length}`);
          const c = await html2canvas(sheets[i], { scale: 1.6, backgroundColor: '#ffffff', width: 794, height: 1123, windowWidth: 794, useCORS: true, logging: false });
          if (i) pdf.addPage();
          pdf.addImage(c.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
          c.width = c.height = 0;
        }
        return new File([pdf.output('blob')], name, { type: 'application/pdf' });
      }
      const h = Math.max(d.documentElement.scrollHeight, d.body.scrollHeight); f.style.height = h + 'px';
      const canvas = await html2canvas(d.body, { scale: 2, backgroundColor: '#ffffff', width: w, windowWidth: w, height: h, windowHeight: h, useCORS: true, logging: false });
      const { jsPDF } = window.jspdf;
      if (thermal) {
        const mmH = h * 80 / w; const pdf = new jsPDF({ unit: 'mm', format: [80, mmH], orientation: 'portrait' });
        pdf.addImage(canvas, 'JPEG', 0, 0, 80, mmH, undefined, 'FAST'); return new File([pdf.output('blob')], name, { type: 'application/pdf' });
      }
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' }); const pagePx = Math.round(canvas.width * 297 / 210);
      for (let y = 0, n = 0; y < canvas.height; y += pagePx, n++) {
        const slice = document.createElement('canvas'); slice.width = canvas.width; slice.height = Math.min(pagePx, canvas.height - y);
        slice.getContext('2d').drawImage(canvas, 0, -y);
        if (n) pdf.addPage();
        pdf.addImage(slice, 'JPEG', 0, 0, 210, slice.height * 210 / canvas.width, undefined, 'FAST');
      }
      return new File([pdf.output('blob')], name, { type: 'application/pdf' });
    } finally { f.remove(); }
  }
  const made = new Map(); // PDFs made for WhatsApp, by name

  function pickFile(filters) {
    const exts = (filters || []).flatMap(f => f.extensions || []).map(e => '.' + e);
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; if (exts.length) i.accept = exts.join(','); i.style.display = 'none'; document.body.appendChild(i);
      const done = v => { i.remove(); res(v); };
      i.addEventListener('cancel', () => done(null));
      i.onchange = async () => { const f = i.files[0]; if (!f) return done(null); done({ name: f.name, path: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); };
      i.click();
    });
  }

  /* ---------- product photos: kept in IndexedDB, shown through object URLs ---------- */
  const imgUrls = new Map();
  async function loadImages() { for (const k of await keys('images')) { const b = await get('images', k); if (b) imgUrls.set(k, URL.createObjectURL(new Blob([b]))); } }
  async function storeImage(name, bytes) { name = clean(name); await put('images', name, bytes); if (imgUrls.has(name)) URL.revokeObjectURL(imgUrls.get(name)); imgUrls.set(name, URL.createObjectURL(new Blob([bytes]))); return name; }

  /* ---------- Google Drive: the same "Hammoud Sync" folder the PC and tablet use ---------- */
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3', FOLDER = 'application/vnd.google-apps.folder';
  let rootId = null; const ids = new Map();
  async function api(method, url, opt = {}, retry = true) {
    const t = await auth(false);
    let r;
    try { r = await fetch(url, { method, headers: Object.assign({ Authorization: 'Bearer ' + t }, opt.headers || {}), body: opt.body || undefined }); }
    catch (e) { throw new Error(tr('No connection to Google Drive.')); }
    if (r.status === 401 && retry) { localStorage.removeItem(T_KEY); throw new Error(tr('Google sign-in needed. Open Settings → Online sync and tap Sync now.')); }
    if (r.status === 404) return null;
    if (r.status >= 400) throw new Error('Google Drive ' + r.status + ': ' + (await r.text()).slice(0, 180));
    if (opt.raw) return new Uint8Array(await r.arrayBuffer());
    const txt = await r.text(); return txt ? JSON.parse(txt) : {};
  }
  const qs = o => new URLSearchParams(o).toString();
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  async function search(q, fields = 'files(id,name,mimeType,size)') {
    const out = []; let page = null;
    do { const r = await api('GET', API + '/files?' + qs(Object.assign({ q, fields: 'nextPageToken,' + fields, pageSize: '1000', spaces: 'drive' }, page ? { pageToken: page } : {}))); out.push(...r.files); page = r.nextPageToken; } while (page);
    return out;
  }
  async function folderId(path, create) {
    if (!rootId) throw new Error('Sync folder not set');
    let id = rootId, cur = '';
    for (const p of String(path || '').split('/').filter(x => x && x !== '.')) {
      cur = cur ? cur + '/' + p : p;
      if (ids.has('d:' + cur)) { id = ids.get('d:' + cur); continue; }
      let f = (await search(`'${id}' in parents and name='${esc(p)}' and mimeType='${FOLDER}' and trashed=false`))[0];
      if (!f) { if (!create) return null; f = await api('POST', API + '/files?fields=id', { body: JSON.stringify({ name: p, mimeType: FOLDER, parents: [id] }), headers: { 'Content-Type': 'application/json' } }); }
      ids.set('d:' + cur, f.id); id = f.id;
    }
    return id;
  }
  const split = file => { const i = file.lastIndexOf('/'); return i < 0 ? ['', file] : [file.slice(0, i), file.slice(i + 1)]; };
  async function fileId(file) {
    if (ids.has('f:' + file)) return ids.get('f:' + file);
    const [dir, name] = split(file); const d = await folderId(dir, false); if (!d) return null;
    const f = (await search(`'${d}' in parents and name='${esc(name)}' and mimeType!='${FOLDER}' and trashed=false`))[0];
    if (f) ids.set('f:' + file, f.id); return f ? f.id : null;
  }
  async function list(sub) {
    const d = await folderId(sub, false); if (!d) return [];
    const kids = await search(`'${d}' in parents and trashed=false`); const pre = sub && sub !== '.' ? sub + '/' : '';
    kids.forEach(f => ids.set((f.mimeType === FOLDER ? 'd:' : 'f:') + pre + f.name, f.id));
    return kids.map(f => ({ name: f.name, dir: f.mimeType === FOLDER, size: +f.size || 0 }));
  }
  async function read(file) { const id = await fileId(file); return id ? api('GET', API + '/files/' + id + '?alt=media', { raw: true }) : null; }
  async function write(file, bytes) {
    const [dir, name] = split(file); const d = await folderId(dir, true); const id = await fileId(file);
    if (id) { await api('PATCH', UP + '/files/' + id + '?uploadType=media', { body: bytes, headers: { 'Content-Type': 'application/octet-stream' } }); return true; }
    const fd = new Blob([`--hsmb\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [d] })}\r\n--hsmb\r\nContent-Type: application/octet-stream\r\n\r\n`, bytes, '\r\n--hsmb--']);
    const r = await api('POST', UP + '/files?uploadType=multipart&fields=id', { body: fd, headers: { 'Content-Type': 'multipart/related; boundary=hsmb' } });
    ids.set('f:' + file, r.id); return true;
  }
  const sync = {
    kind: 'gdrive',
    prepare: interactive => ok(auth(interactive).then(() => true)),
    async set(dir) { const id = dir ? String(dir).replace(/^gdrive:/, '') : null; if (id !== rootId) { rootId = id; ids.clear(); } localStorage.setItem(SYNC_ON, id ? '1' : '0'); return true; },
    list: sub => ok(list(sub)), read: file => ok(read(file)), write: (file, bytes) => ok(write(file, bytes)),
    pushImages: () => ok((async () => { const remote = new Set((await list('images')).map(f => f.name)); let n = 0; for (const k of await keys('images')) if (!remote.has(k)) { await write('images/' + k, await get('images', k)); n++; } return n; })()),
    pullImages: () => ok((async () => { const local = new Set(await keys('images')); let n = 0; for (const f of await list('images')) if (!f.dir && !local.has(f.name) && !/\.(tmp|part)$/.test(f.name)) { const b = await read('images/' + f.name); if (b) { await storeImage(f.name, b); n++; } } return n; })()),
    guessDrive: async () => [],
    findShop: interactive => ok((async () => {
      await auth(interactive);
      const folders = await search(`name='Hammoud Sync' and mimeType='${FOLDER}' and trashed=false`, 'files(id,name,modifiedTime)');
      const out = [];
      for (const f of folders) { const has = await search(`'${f.id}' in parents and name='sync.json' and trashed=false`); out.push({ id: f.id, hasShop: has.length > 0, modified: f.modifiedTime }); }
      return out.sort((a, b) => (b.hasShop - a.hasShop) || String(b.modified).localeCompare(String(a.modified)));
    })()),
    createShop: () => ok(api('POST', API + '/files?fields=id', { body: JSON.stringify({ name: 'Hammoud Sync', mimeType: FOLDER, parents: ['root'] }), headers: { 'Content-Type': 'application/json' } }).then(r => r.id))
  };

  window.desktop = {
    platform: 'web',
    loadDb: async () => { const v = await get('kv', 'db'); if (!v) return null; return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: v.iv }, await key(), v.data)); },
    saveDb: async bytes => { const iv = crypto.getRandomValues(new Uint8Array(12)); const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), bytes); const old = await get('kv', 'db'); if (old) await put('kv', 'db_prev', old); await put('kv', 'db', { iv, data }); return true; },
    resetDb: async () => { await del('kv', 'db'); await del('kv', 'db_prev'); localStorage.removeItem(SYNC_ON); return true; },
    saveFile: (name, bytes) => ok(shareSheet(new File([bytes], clean(name), { type: mimeFor(name) }), '', tr('File ready')).then(() => clean(name))),
    openFile: filters => ok(pickFile(filters)),
    openDir: async () => ({ error: tr('Choosing a folder is not available on the phone. Add pictures on the PC; they reach the phone through sync.') }),
    dirImages: async () => ({ error: tr('Choosing a folder is not available on the phone. Add pictures on the PC; they reach the phone through sync.') }),
    savePdf: (name, html, sub, auto) => ok((async () => {
      const file = await htmlToPdf(html, clean(/\.pdf$/i.test(name) ? name : name + '.pdf'));
      if (auto) { made.set(file.name, file); return file.name; }
      await shareSheet(file, '', tr('PDF ready')); return file.name;
    })()),
    printHtml: html => ok(new Promise(res => { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-10000px;width:794px;height:1123px;border:0'; document.body.appendChild(f); f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (_) { } setTimeout(() => f.remove(), 60000); res(true); }, 300); }; f.srcdoc = html; })),
    saveImage: (name, bytes) => ok(storeImage(name, bytes)),
    whatsapp: (phone, text) => ok((async () => { location.href = 'https://wa.me/' + String(phone).replace(/\D/g, '') + '?text=' + encodeURIComponent(text); return 'whatsapp'; })()),
    whatsappPdf: (phone, text, name) => ok((async () => {
      const file = made.get(name);
      if (!file) { location.href = 'https://wa.me/' + String(phone).replace(/\D/g, '') + '?text=' + encodeURIComponent(text); return 'text'; }
      await shareSheet(file, text, tr('Send on WhatsApp'), tr('Tap Share, choose WhatsApp, then the customer. The message goes with the PDF.'));
      return 'share';
    })()),
    clipFile: async () => false, showFile: async () => true,
    openLogs: () => ok(shareSheet(new File([(JSON.parse(localStorage.getItem('hsm_log') || '[]')).join('\n')], 'hammoud-log.txt', { type: 'text/plain' }), '', tr('Error log')).then(() => tr('Error log ready to share'))),
    log: msg => log(msg),
    info: async () => { await loadImages().catch(() => { }); return { version: CFG.version || '1.2.3', host: /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Phone', platform: 'web', dataDir: 'browser', imgDir: 'browser', exportDir: tr('Share menu'), encrypted: true }; },
    imgUrl: name => imgUrls.get(clean(name)) || '',
    onBeforeClose: cb => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cb(); }),
    readyToClose: () => { },
    imagesAll: () => ok((async () => { const o = {}; for (const k of await keys('images')) o[k] = new Uint8Array(await get('images', k)); return o; })()),
    imagesRestore: files => ok((async () => { for (const [k, v] of Object.entries(files || {})) await storeImage(k, v); return Object.keys(files || {}).length; })()),
    sync, _made: made
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && window.Sync && Sync.enabled() && window.S && S.user) Sync.now(true); });
  const phone = () => Math.min(screen.width, innerWidth) < 760;
  document.documentElement.classList.add('touch', 'web');
  if (phone()) document.documentElement.classList.add('phone');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
})();
