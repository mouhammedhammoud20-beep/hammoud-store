/* Free multi-PC sync through a shared cloud folder (Google Drive for desktop, OneDrive, Dropbox…). No server needed.
   Safety rules:
   - The live database never goes into the cloud folder (a synced SQLite file can corrupt).
   - Each PC writes only its own files (changes/<deviceId>/…), so the cloud never merges two writers on one file.
   - Every file is encrypted with a key derived from a sync passphrase shared by the shop's PCs (AES-256-GCM).
   - Rows carry UUIDs + updated_at; the newest version wins. Stock quantity is recomputed from stock movements,
     so two PCs selling the same item at the same time both count. */
window.Sync = (() => {
  const TABLES = ['settings', 'users', 'categories', 'partners', 'products', 'sales', 'sale_items', 'purchases', 'purchase_items', 'stock_moves', 'cash_entries', 'audit_log'];
  const KEY = { settings: 'key' };
  const UNIQUE = { categories: 'name', products: 'sku', users: 'username', sales: 'number', purchases: 'number' };
  const LOCAL_SETTINGS = ['demo_data']; // never shared
  const SUB = 'Hammoud Sync';
  const enc = new TextEncoder(), dec = new TextDecoder();
  let timer = null, running = false, status = { state: 'off', msg: '', at: null };

  const meta = k => DB.val('SELECT value FROM meta WHERE key=?', [k]);
  const setMeta = (k, v) => v == null ? DB.run('DELETE FROM meta WHERE key=?', [k]) : DB.run('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, String(v)]);
  const enabled = () => !!(window.desktop && meta('sync_dir') && meta('sync_key'));
  const tr = s => I18N.tr(s);

  /* ---------- crypto ---------- */
  async function deriveKey(pass, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, 256));
  }
  const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function seal(obj, raw) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(raw), enc.encode(JSON.stringify(obj))));
    const out = new Uint8Array(4 + 12 + ct.length); out.set(enc.encode('HSC1')); out.set(iv, 4); out.set(ct, 16); return out;
  }
  async function open(bytes, raw) {
    if (!bytes || dec.decode(bytes.slice(0, 4)) !== 'HSC1') throw new Error('Not a sync file');
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(4, 16) }, await aes(raw), bytes.slice(16))));
  }
  const keyBytes = () => DB.unb64(meta('sync_key'));

  /* ---------- change tracking with SQLite triggers ---------- */
  function installTriggers() {
    DB.run('CREATE TABLE IF NOT EXISTS sync_log(seq INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, rid TEXT)');
    DB.run('CREATE TABLE IF NOT EXISTS sync_files(dev TEXT, name TEXT, PRIMARY KEY(dev, name))');
    for (const t of TABLES) {
      const k = KEY[t] || 'id';
      const when = "WHEN (SELECT value FROM meta WHERE key='sync_applying') IS NULL";
      DB.run(`CREATE TRIGGER IF NOT EXISTS sync_${t}_i AFTER INSERT ON ${t} ${when} BEGIN INSERT INTO sync_log(tbl,rid) VALUES('${t}', NEW.${k}); END`);
      DB.run(`CREATE TRIGGER IF NOT EXISTS sync_${t}_u AFTER UPDATE ON ${t} ${when} BEGIN INSERT INTO sync_log(tbl,rid) VALUES('${t}', NEW.${k}); END`);
      DB.run(`CREATE TRIGGER IF NOT EXISTS sync_${t}_d AFTER DELETE ON ${t} ${when} BEGIN INSERT INTO sync_log(tbl,rid) VALUES('${t}', OLD.${k}); END`);
    }
  }
  function dropTriggers() { for (const t of TABLES) for (const x of ['i', 'u', 'd']) DB.run(`DROP TRIGGER IF EXISTS sync_${t}_${x}`); }
  function logEverything() { for (const t of TABLES) DB.run(`INSERT INTO sync_log(tbl,rid) SELECT '${t}', ${KEY[t] || 'id'} FROM ${t}`); }

  /* ---------- export my changes ---------- */
  async function pushChanges() {
    const last = DB.val('SELECT MAX(seq) FROM sync_log'); if (!last) return 0;
    const keys = DB.all('SELECT tbl, rid FROM sync_log WHERE seq<=? GROUP BY tbl, rid', [last]);
    const rows = [];
    for (const { tbl, rid } of keys) {
      if (!TABLES.includes(tbl)) continue;
      if (tbl === 'settings' && LOCAL_SETTINGS.includes(rid)) continue;
      const r = DB.one(`SELECT * FROM ${tbl} WHERE ${KEY[tbl] || 'id'}=?`, [rid]);
      rows.push(r ? { t: tbl, r } : { t: tbl, del: rid, at: new Date().toISOString() });
    }
    const dev = meta('device_id'); const chunk = 3000;
    for (let i = 0; i < rows.length; i += chunk) {
      const name = `changes/${dev}/${Date.now().toString(36).padStart(10, '0')}-${String(i / chunk).padStart(3, '0')}.hsc`;
      UI.D(await window.desktop.sync.write(name, await seal({ v: 1, device: dev, rows: rows.slice(i, i + chunk) }, keyBytes())));
    }
    DB.run('DELETE FROM sync_log WHERE seq<=?', [last]);
    return rows.length;
  }

  /* ---------- apply other PCs' changes ---------- */
  function upsert(t, r, touched) {
    const k = KEY[t] || 'id';
    const cols = DB.all(`PRAGMA table_info(${t})`).map(c => c.name).filter(c => c in r);
    const cur = DB.one(`SELECT ${cols.includes('updated_at') ? 'updated_at' : 'NULL'} u FROM ${t} WHERE ${k}=?`, [r[k]]);
    const stamp = r.updated_at || r.created_at || r.ts || '';
    if (cur && cur.u && stamp && cur.u > stamp) return false; // mine is newer
    const u = UNIQUE[t];
    if (u && r[u] != null) {
      const clash = DB.one(`SELECT ${k} id FROM ${t} WHERE ${u}=? AND ${k}<>?`, [r[u], r[k]]);
      if (clash) {
        if (t === 'categories') { // same category typed on two PCs: keep one, point products at it
          DB.run('UPDATE products SET category_id=? WHERE category_id=?', [clash.id, r[k]]); touched.catAlias[r[k]] = clash.id; return false;
        }
        r = Object.assign({}, r, { [u]: r[u] + '-' + (r[k] || '').slice(0, 4).toUpperCase() });
      }
    }
    if (t === 'products' && touched.catAlias[r.category_id]) r = Object.assign({}, r, { category_id: touched.catAlias[r.category_id] });
    DB.run(`INSERT INTO ${t}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')}) ON CONFLICT(${k}) DO UPDATE SET ${cols.filter(c => c !== k).map(c => `${c}=excluded.${c}`).join(',')}`, cols.map(c => r[c] === undefined ? null : r[c]));
    if (t === 'stock_moves' || t === 'products') touched.products.add(t === 'products' ? r.id : r.product_id);
    return true;
  }
  async function pullChanges() {
    const me = meta('device_id');
    // every file read so far is remembered one by one, so a file that arrives late (cloud uploads are not in order) is still read
    DB.run('CREATE TABLE IF NOT EXISTS sync_files(dev TEXT, name TEXT, PRIMARY KEY(dev, name))');
    const devs = (UI.D(await window.desktop.sync.list('changes')) || []).filter(d => d.dir && d.name !== me);
    const touched = { products: new Set(), catAlias: {} }; let n = 0;
    for (const d of devs) {
      const done = new Set(DB.all('SELECT name FROM sync_files WHERE dev=?', [d.name]).map(r => r.name));
      const files = (UI.D(await window.desktop.sync.list('changes/' + d.name)) || []).filter(f => !f.dir && f.name.endsWith('.hsc') && !done.has(f.name)).map(f => f.name).sort();
      for (const f of files) {
        let data;
        try { data = await open(UI.D(await window.desktop.sync.read(`changes/${d.name}/${f}`)), keyBytes()); }
        catch (e) { window.desktop.log('sync: cannot read ' + f + ' ' + e.message); continue; } // maybe still uploading; retried next time
        const rows = data.rows.slice().sort((a, b) => TABLES.indexOf(a.t) - TABLES.indexOf(b.t));
        setMeta('sync_applying', '1');
        try {
          DB.run('PRAGMA foreign_keys=OFF');
          DB.tx(() => rows.forEach(x => {
            if (!TABLES.includes(x.t)) return;
            if (x.t === 'settings' && LOCAL_SETTINGS.includes((x.r || {}).key || x.del)) return;
            if (x.del) { DB.run(`DELETE FROM ${x.t} WHERE ${KEY[x.t] || 'id'}=?`, [x.del]); return; }
            if (upsert(x.t, x.r, touched)) n++;
          }));
        } finally { DB.run('PRAGMA foreign_keys=ON'); setMeta('sync_applying', null); }
        DB.run('INSERT OR IGNORE INTO sync_files(dev, name) VALUES(?, ?)', [d.name, f]);
      }
    }
    if (touched.products.size) { // stock = sum of all movements from every PC
      setMeta('sync_applying', '1');
      try { DB.tx(() => touched.products.forEach(id => DB.run('UPDATE products SET qty=COALESCE((SELECT SUM(qty) FROM stock_moves WHERE product_id=?),0) WHERE id=?', [id, id]))); }
      finally { setMeta('sync_applying', null); }
    }
    return n;
  }

  /* ---------- devices ---------- */
  async function devices() {
    const list = UI.D(await window.desktop.sync.list('devices')) || [];
    const out = [];
    for (const f of list.filter(x => x.name.endsWith('.json'))) { try { out.push(JSON.parse(dec.decode(UI.D(await window.desktop.sync.read('devices/' + f.name))))); } catch (_) { } }
    return out;
  }
  async function heartbeat() {
    const info = { id: meta('device_id'), name: meta('device_name'), code: meta('device_code'), seen: new Date().toISOString(), version: (window.APPINFO || {}).version };
    UI.D(await window.desktop.sync.write(`devices/${info.id}.json`, enc.encode(JSON.stringify(info))));
  }

  /* ---------- run ---------- */
  function setStatus(state, msg) { status = { state, msg: msg || '', at: new Date() }; const b = document.getElementById('syncBadge'); if (b) b.outerHTML = badge(); }
  function badge() {
    if (!enabled()) return `<span class="badge neutral" id="syncBadge">${tr('Offline')}</span>`;
    const cls = { ok: 'ok', err: 'err', run: 'run' }[status.state] || '';
    const t = status.state === 'err' ? tr('Sync problem') : status.state === 'run' ? tr('Syncing…') : tr('Synced') + (status.at ? ' ' + status.at.toTimeString().slice(0, 5) : '');
    return `<span class="badge neutral" id="syncBadge" title="${UI.esc(status.msg)}" data-go="#/settings" style="cursor:pointer"><i class="sync-dot ${cls}"></i>${t}</span>`;
  }
  async function now(quiet) {
    if (!enabled() || running) return;
    running = true; setStatus('run');
    try {
      if (window.desktop.sync.prepare) UI.D(await window.desktop.sync.prepare(!quiet)); // tablet: Google sign-in (asks only when tapped)
      UI.D(await window.desktop.sync.set(meta('sync_dir')));
      const sent = await pushChanges();
      const got = await pullChanges();
      await window.desktop.sync.pushImages(); await window.desktop.sync.pullImages();
      await heartbeat();
      setMeta('sync_last', new Date().toISOString());
      await DB.saveNow();
      setStatus('ok', `${sent} ${tr('sent')}, ${got} ${tr('received')}`);
      if (got && !document.querySelector('.overlay')) App.route();
      if (!quiet) UI.toast(`${tr('Sync done')}: ${sent} ${tr('sent')}, ${got} ${tr('received')}`, 'ok');
    } catch (e) {
      setStatus('err', e.message); window.desktop.log('sync error: ' + e.message);
      if (!quiet) UI.toast(tr('Sync problem') + ': ' + e.message, 'err');
    } finally { running = false; }
  }
  function start() {
    clearInterval(timer); if (!enabled()) return;
    installTriggers(); setTimeout(() => now(true), 1500);
    timer = setInterval(() => now(true), 2 * 60 * 1000);
  }

  /* ---------- set up / join ---------- */
  async function setup({ dir, pass, name }) {
    if (!pass || pass.length < 8) throw new Error(tr('Use a sync passphrase of at least 8 characters.'));
    const root = dir.startsWith('gdrive:') ? dir : dir.replace(/[\\/]+$/, '') + (/[\\/]Hammoud Sync$/.test(dir) ? '' : (dir.includes('\\') ? '\\' : '/') + SUB);
    UI.D(await window.desktop.sync.set(root));
    let head = UI.D(await window.desktop.sync.read('sync.json')); let raw;
    if (head) { // joining an existing shop
      head = JSON.parse(dec.decode(head)); raw = await deriveKey(pass, DB.unb64(head.salt));
      try { await open(DB.unb64(head.check), raw); } catch (_) { throw new Error(tr('Wrong sync passphrase for this folder.')); }
    } else {
      const salt = crypto.getRandomValues(new Uint8Array(16)); raw = await deriveKey(pass, salt);
      head = { v: 1, app: 'Hammoud Store Manager', created: new Date().toISOString(), salt: DB.b64(salt), check: DB.b64(await seal({ ok: true }, raw)) };
      UI.D(await window.desktop.sync.write('sync.json', enc.encode(JSON.stringify(head, null, 1))));
    }
    const others = await devices();
    const id = meta('device_id') || DB.uuid();
    const used = others.filter(d => d.id !== id).map(d => d.code);
    const code = meta('device_code') && !used.includes(meta('device_code')) ? meta('device_code') : 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split('').find(c => !used.includes(c));
    return { root, raw, id, code, name: name || (window.APPINFO || {}).host || 'PC', joining: others.some(d => d.id !== id) };
  }
  async function commit(cfg, mode) {
    const before = DB.exportBytes();
    if (mode === 'replace') { // this PC adopts the shared data
      dropTriggers();
      setMeta('sync_applying', '1');
      DB.run('PRAGMA foreign_keys=OFF');
      DB.tx(() => TABLES.slice().reverse().forEach(t => DB.run(t === 'settings' ? `DELETE FROM settings WHERE key NOT IN (${LOCAL_SETTINGS.map(() => '?').join(',')})` : `DELETE FROM ${t}`, t === 'settings' ? LOCAL_SETTINGS : [])));
      DB.run('PRAGMA foreign_keys=ON'); setMeta('sync_applying', null);
      DB.run("DELETE FROM settings WHERE key='demo_data'");
    }
    setMeta('device_id', cfg.id); setMeta('device_name', cfg.name); setMeta('device_code', cfg.code);
    setMeta('sync_dir', cfg.root); setMeta('sync_key', DB.b64(cfg.raw)); setMeta('sync_applied', null); DB.run('DROP TABLE IF EXISTS sync_files');
    installTriggers();
    if (mode !== 'replace') logEverything(); // share everything this PC has
    S.audit('sync.enable', `${cfg.name} (${cfg.code}) ${mode}`);
    await DB.saveNow();
    start(); await now(true);
    if (mode === 'replace' && !DB.val('SELECT COUNT(*) FROM users WHERE active=1')) { // shared data not readable yet: undo, keep this PC usable
      clearInterval(timer); await DB.replaceWith(before); setStatus('off');
      throw new Error(tr('The shared data could not be read yet. Wait until Google Drive finishes downloading, then try again.'));
    }
  }
  async function disable() {
    clearInterval(timer); dropTriggers(); DB.run('DROP TABLE IF EXISTS sync_log'); DB.run('DROP TABLE IF EXISTS sync_files');
    ['sync_dir', 'sync_key', 'sync_applied', 'sync_last', 'device_code'].forEach(k => setMeta(k, null));
    await window.desktop.sync.set(null); setStatus('off'); S.audit('sync.disable', ''); await DB.saveNow();
  }

  /* ---------- Settings → Online sync ---------- */
  async function settingsPanel(body, rerender) {
    const { esc, icon } = UI;
    const how = `<div class="card"><div class="card-h"><h3>How it works</h3></div><div class="card-b" style="line-height:1.75">
      <p>${tr('Free sync uses a folder that your cloud drive keeps in step on every computer, for example Google Drive for desktop. No server and no monthly fee.')}</p>
      <ol style="padding-inline-start:18px;margin:8px 0">
        <li>${tr('Install Google Drive for desktop on each PC and sign in with the same shop account.')}</li>
        <li>${tr('On the main PC: choose the Google Drive folder here and set a sync passphrase.')}</li>
        <li>${tr('On the other PCs: choose the same folder and type the same passphrase, then choose “Use the shared data”.')}</li></ol>
      <p class="muted" style="font-size:12.5px">${tr('Changes reach the other PCs within about 2 minutes while both are online. Each PC keeps working offline and catches up later. Everything in the cloud folder is encrypted with your passphrase. The live database is never put in the cloud folder, so it cannot be corrupted by the cloud sync.')}</p></div></div>`;
    if (!window.desktop) { body.innerHTML = `<div class="cols"><div class="card"><div class="card-b">${tr('Sync is available in the desktop app.')}</div></div>${how}</div>`; return; }
    if (enabled()) {
      const devs = await devices().catch(() => []);
      body.innerHTML = `<div class="cols"><div class="card"><div class="card-h"><h3>${icon('sync')} ${tr('Sync is on')}</h3>${badge()}</div><div class="card-b">
        <table class="t"><tbody><tr><td>${tr('Shared folder')}</td><td dir="ltr" style="word-break:break-all">${String(meta('sync_dir')).startsWith('gdrive:') ? 'Google Drive › My Drive › Hammoud Sync' : esc(meta('sync_dir'))}</td></tr>
        <tr><td>${tr('This computer')}</td><td>${esc(meta('device_name'))} · ${tr('code')} <b>${esc(meta('device_code'))}</b></td></tr>
        <tr><td>${tr('Last sync')}</td><td>${meta('sync_last') ? UI.fdatetime(meta('sync_last')) : '—'}</td></tr></tbody></table>
        <h4 style="margin:16px 0 6px">${tr('Computers in this shop')}</h4>
        <table class="t"><thead><tr><th>${tr('Name')}</th><th>${tr('Code')}</th><th>${tr('Last seen')}</th></tr></thead><tbody>${devs.map(d => `<tr><td>${esc(d.name)}${d.id === meta('device_id') ? ' <span class="badge neutral">' + tr('this PC') + '</span>' : ''}</td><td>${esc(d.code)}</td><td>${d.seen ? UI.fdatetime(d.seen) : ''}</td></tr>`).join('')}</tbody></table>
        <p class="muted" style="font-size:12.5px">${tr('Invoices made on this PC are numbered with its code, for example')} ${esc(S.setting('invoice_prefix'))}${new Date().getFullYear()}-${esc(meta('device_code'))}-00001.</p>
        <div class="actions" style="margin-top:12px"><button class="btn primary" id="snow">${icon('sync')} ${tr('Sync now')}</button><button class="btn danger" id="soff">${tr('Turn off sync on this PC')}</button></div></div></div>${how}</div>`;
      body.querySelector('#snow').onclick = async () => { await now(); rerender(); };
      body.querySelector('#soff').onclick = async () => { if (await UI.confirmBox(tr('Turn off sync?'), tr('This PC keeps its data but stops sending and receiving changes.'), tr('Turn off'), true)) { await disable(); rerender(); } };
      return;
    }
    if (window.desktop.sync.kind === 'gdrive') return tabletPanel(body, rerender, how);
    const guesses = UI.D(await window.desktop.sync.guessDrive()) || [];
    body.innerHTML = `<div class="cols"><div class="card"><div class="card-h"><h3>${icon('sync')} ${tr('Connect this PC')}</h3></div><div class="card-b grid" style="gap:12px">
      <label class="field"><span>${tr('Shared folder (Google Drive, OneDrive or Dropbox)')}</span><div style="display:flex;gap:8px"><input class="input" name="dir" dir="ltr" value="${esc(guesses[0] || '')}" placeholder="G:\\My Drive"><button class="btn" id="pick">${tr('Browse…')}</button></div></label>
      ${guesses.length ? `<div class="muted" style="font-size:12px;margin-top:-6px">${tr('Found Google Drive at')} ${guesses.map(esc).join(', ')}</div>` : `<div class="muted" style="font-size:12px;margin-top:-6px">${tr('Google Drive for desktop was not found. Install it, or choose any folder your cloud drive syncs.')}</div>`}
      <label class="field"><span>${tr('Sync passphrase (same on every PC, at least 8 characters)')}</span><input class="input" type="password" name="pass" autocomplete="new-password"></label>
      <label class="field"><span>${tr('Name of this computer')}</span><input class="input" name="name" value="${esc(meta('device_name') || (window.APPINFO || {}).host || '')}"></label>
      <div class="err-msg"></div><div><button class="btn primary" id="go">${tr('Connect')}</button></div></div></div>${how}</div>`;
    body.querySelector('#pick').onclick = async () => { const d = UI.D(await window.desktop.openDir()); if (d) body.querySelector('[name=dir]').value = d; };
    body.querySelector('#go').onclick = async () => {
      const err = body.querySelector('.err-msg'); err.textContent = '';
      const f = UI.formData(body);
      try {
        if (!f.dir.trim()) throw new Error(tr('Choose the shared folder.'));
        const cfg = await setup({ dir: f.dir.trim(), pass: f.pass, name: f.name.trim() });
        if (cfg.joining) {
          UI.modal({ title: tr('This folder already has shop data'), body: `<p>${tr('Another computer already shares its data in this folder. Normally this PC should use the shared data.')}</p><p class="muted">${tr('“Use the shared data” replaces this PC’s products, invoices and accounts with the shared ones. “Merge” adds this PC’s records to the shared data (only if this PC has real records that the others do not have).')}</p>`,
            actions: [{ label: tr('Cancel'), onClick: () => { } }, { label: tr('Merge'), onClick: async () => { await commit(cfg, 'merge'); rerender(); App.shell(); } }, { label: tr('Use the shared data'), cls: 'primary', onClick: async () => { await commit(cfg, 'replace'); App.loginScreen(tr('Sign in with an account from the shared shop data.')); } }] });
        } else { await commit(cfg, 'share'); rerender(); App.shell(); }
      } catch (e) { err.textContent = e.message; }
    };
  }
  /* ---------- tablet: connect through the Google account instead of a folder ---------- */
  async function tabletPanel(body, rerender) {
    const { esc, icon } = UI;
    const steps = `<div class="card"><div class="card-h"><h3>${tr('How it works')}</h3></div><div class="card-b" style="line-height:1.75">
      <ol style="padding-inline-start:18px;margin:0 0 8px">
        <li>${tr('On the PC: turn on Online sync with the Google Drive folder (My Drive) and a sync passphrase.')}</li>
        <li>${tr('Here: sign in with the same Google account, type the same passphrase, then choose “Use the shared data”.')}</li></ol>
      <p class="muted" style="font-size:12.5px">${tr('Sales and changes reach the PC within about 2 minutes while both are online. The tablet keeps working without internet and catches up later. Everything in Google Drive is encrypted with your passphrase.')}</p></div></div>`;
    body.innerHTML = `<div class="cols"><div class="card"><div class="card-h"><h3>${icon('sync')} ${tr('Connect this device')}</h3></div><div class="card-b grid" style="gap:12px">
      <div><button class="btn" id="gsign">${tr('Sign in with Google')}</button> <span class="muted" id="gstate"></span></div>
      <label class="field"><span>${tr('Sync passphrase (same as on the PC)')}</span><input class="input" type="password" name="pass" autocomplete="new-password"></label>
      <label class="field"><span>${tr('Name of this device')}</span><input class="input" name="name" value="${esc(meta('device_name') || (window.desktop.platform === 'web' ? 'iPhone' : 'Tablet'))}"></label>
      <div class="err-msg"></div><div><button class="btn primary" id="go" disabled>${tr('Connect')}</button></div></div></div>${steps}</div>`;
    let folder = null;
    const state = body.querySelector('#gstate'), go = body.querySelector('#go'), err = body.querySelector('.err-msg');
    body.querySelector('#gsign').onclick = async () => {
      err.textContent = ''; state.textContent = tr('Signing in…');
      try {
        const found = UI.D(await window.desktop.sync.findShop(true)) || [];
        folder = found.find(f => f.hasShop) || null;
        if (folder) { state.textContent = '✓ ' + tr('Shop data found in Google Drive.'); go.disabled = false; }
        else {
          state.textContent = '';
          if (await UI.confirmBox(tr('No shop data in this Google Drive'), tr('Turn on Online sync on the PC first (Settings → Online sync, Google Drive folder), wait a minute, then sign in here again. Or start a new shared folder from this tablet.'), tr('Start new from this device'))) {
            folder = { id: UI.D(await window.desktop.sync.createShop()), hasShop: false }; state.textContent = '✓ ' + tr('New shared folder created.'); go.disabled = false;
          }
        }
      } catch (e) { state.textContent = ''; err.textContent = e.message; }
    };
    go.onclick = async () => {
      err.textContent = ''; const f = UI.formData(body);
      try {
        if (!folder) throw new Error(tr('Sign in with Google first.'));
        go.disabled = true; go.textContent = tr('Connecting…');
        const cfg = await setup({ dir: 'gdrive:' + folder.id, pass: f.pass, name: f.name.trim() || 'Device' });
        if (cfg.joining) {
          UI.modal({ title: tr('This folder already has shop data'), body: `<p>${tr('“Use the shared data” replaces this device’s data with the shop data from the PC. This is the normal choice.')}</p>`,
            actions: [{ label: tr('Cancel'), onClick: () => { go.disabled = false; go.textContent = tr('Connect'); } }, { label: tr('Merge'), onClick: async () => { await commit(cfg, 'merge'); rerender(); App.shell(); } },
              { label: tr('Use the shared data'), cls: 'primary', onClick: async () => { UI.toast(tr('Downloading the shop data…')); await commit(cfg, 'replace'); App.loginScreen(tr('Sign in with an account from the shared shop data.')); } }] });
        } else { await commit(cfg, 'share'); rerender(); App.shell(); }
      } catch (e) { err.textContent = e.message; go.disabled = false; go.textContent = tr('Connect'); }
    };
  }
  return { start, now, enabled, badge, settingsPanel, status: () => status, _test: { pushChanges, pullChanges, setup, commit } };
})();
