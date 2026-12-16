window.Pages = window.Pages || {};
window.App = (function () {
  const { esc, icon } = UI;
  const root = document.getElementById('root');
  const NAV = [
    { group: 'Overview' }, { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', perm: 'dashboard' },
    { group: 'Sell' }, { id: 'pos', label: 'Point of Sale', icon: 'pos', perm: 'pos' }, { id: 'sales', label: 'Invoices & Quotes', icon: 'sales', perm: 'sales' }, { id: 'partners', label: 'Customers & Suppliers', icon: 'partners', perm: 'partners' },
    { group: 'Stock' }, { id: 'inventory', label: 'Inventory', icon: 'inventory', perm: 'inventory' }, { id: 'purchases', label: 'Purchases', icon: 'purchases', perm: 'purchases' },
    { group: 'Accounting' }, { id: 'cash', label: 'Cash Flow', icon: 'cash', perm: 'cash' }, { id: 'reports', label: 'Financial Reports', icon: 'reports', perm: 'reports' }, { id: 'forecast', label: 'Profit Forecast', icon: 'forecast', perm: 'forecast' },
    { group: 'System' }, { id: 'settings', label: 'Settings & Users', icon: 'settings', perm: 'settings' }, { id: 'guide', label: 'User Guide', icon: 'guide', perm: null }
  ];
  // on a phone only these screens are offered (the rest stays on the PC)
  const PHONE_IDS = ['dashboard', 'pos', 'sales', 'partners', 'inventory', 'reports', 'settings', 'guide'];
  const isPhone = () => document.documentElement.classList.contains('phone');
  let lockTimer;

  async function boot() {
    I18N.start();
    root.innerHTML = '<div class="empty" style="padding-top:30vh">Opening secure data store…</div>';
    try {
      if (window.desktop) window.APPINFO = await window.desktop.info();
      const fresh = await DB.init();
      if (fresh) await firstRun(); else loginScreen();
      try { if (typeof ArabicNames !== 'undefined') { const n = ArabicNames.run(); if (n) console.log('Arabic names added:', n); } } catch (e) { console.warn(e); }
      if (window.Sync) Sync.start();
    } catch (e) { root.innerHTML = `<div class="empty" style="padding-top:30vh"><h2>Could not open the data file</h2><p>${esc(e.message)}</p></div>`; console.error(e); }
  }

  function firstRun() {
    if (window.desktop && window.desktop.platform === 'web') return new Promise(res => {
      root.innerHTML = `<div class="login-wrap">${art()}<div class="login-form"><div class="login-card">
        <h2>Set up this phone</h2><p class="muted">The shop data comes from your PC through Google Drive. Next you sign in with the shop's Google account and type the sync passphrase.</p>
        <div class="grid" style="margin-top:20px"><button class="btn primary lg" data-phone>Continue</button></div><div class="err-msg"></div></div></div></div>`;
      root.querySelector('[data-phone]').onclick = async () => {
        root.querySelector('[data-phone]').disabled = true;
        await Seed.run({ demoHistory: false }); await S.login('admin', 'admin123');
        Pages.settings.tab = 'sync'; shell(); location.hash = '#/settings'; route(); res();
      };
    });
    return new Promise(res => {
      root.innerHTML = `<div class="login-wrap">${art()}<div class="login-form"><div class="login-card">
        <h2>Welcome</h2><p class="muted">This is the first time the app runs on this computer. How would you like to start?</p>
        <div class="grid" style="margin-top:20px">
          <button class="btn primary lg" data-demo>Start with demo data (recommended for the presentation)</button>
          <button class="btn lg" data-blank>Start with real products only (no history)</button>
        </div><p class="small muted" style="margin-top:14px">Both options load the ${SEED_PRODUCTS.length} products from the store's current stock list. Demo data adds 6 months of simulated sales, purchases and expenses so every report has numbers.</p>
        <div class="err-msg"></div></div></div></div>`;
      const go = async demo => { root.querySelectorAll('button').forEach(b => b.disabled = true); root.querySelector('.err-msg').textContent = 'Preparing data, please wait…'; await new Promise(r => setTimeout(r, 30)); await Seed.run({ demoHistory: demo }); loginScreen(); res(); };
      root.querySelector('[data-demo]').onclick = () => go(true);
      root.querySelector('[data-blank]').onclick = () => go(false);
    });
  }
  const art = () => `<div class="login-art"><div class="login-brand"><img src="${BRAND.horizontalWhite}" alt="${esc(S.setting('store_name'))}"></div>
    <div><h1>Run the whole store<br>from one place.</h1><ul><li>Point of sale with printable receipts and invoices</li><li>Live inventory with low-stock alerts</li><li>Cash flow, profit &amp; loss and balance sheet</li><li>Profit forecast and reorder suggestions</li><li>Works offline. Data is encrypted on this computer.</li></ul></div>
    <div class="small" style="opacity:.6">Store Manager v${(window.APPINFO || {}).version || '1.2'}</div></div>`;

  function loginScreen(msg) {
    S.logout(); clearTimeout(lockTimer);
    root.innerHTML = `<div class="login-wrap">${art()}<div class="login-form" style="position:relative"><button type="button" class="btn sm lang-btn" id="langLogin" style="position:absolute;top:20px;inset-inline-end:20px">${I18N.lang === 'ar' ? 'English' : 'العربية'}</button><form class="login-card" autocomplete="off">
      <h2>Sign in</h2><p class="muted">${msg ? esc(msg) : 'Use your store account to continue.'}</p>
      <div class="grid" style="margin-top:22px"><label class="field"><span>Username</span><input class="input" name="u" autocapitalize="off" autocorrect="off"></label>
      <label class="field"><span>Password</span><input class="input" type="password" name="p"></label>
      <button class="btn primary lg" type="submit">Sign in</button></div><div class="err-msg"></div>
      ${S.setting('demo_data') === '1' ? `<div class="card" style="margin-top:18px"><div class="card-b small"><b>Demo accounts</b><br>Owner: admin / admin123<br>Manager: manager / manager123<br>Cashier: cashier / cashier123</div></div>` : ''}
      </form></div></div>`;
    const f = root.querySelector('form');
    root.querySelector('#langLogin').onclick = () => { I18N.setLang(I18N.lang === 'ar' ? 'en' : 'ar'); loginScreen(msg); };
    f.onsubmit = async e => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Checking…';
      try { const u = await S.login(f.u.value, f.p.value); if (S.setting('demo_data') !== '1' && ['admin123', 'manager123', 'cashier123'].includes(f.p.value) && !(window.desktop && window.desktop.platform === 'web' && !Sync.enabled())) return forcePassword(u); shell(); route(); }
      catch (err) { f.querySelector('.err-msg').textContent = err.message; b.disabled = false; b.textContent = 'Sign in'; }
    };
  }

  function forcePassword(u) {
    root.innerHTML = `<div class="login-wrap">${art()}<div class="login-form"><form class="login-card" autocomplete="off">
      <h2>Choose a new password</h2><p class="muted">${esc(u.full_name || u.username)}, you are using the starting password. Set your own password before continuing.</p>
      <div class="grid" style="margin-top:22px"><label class="field"><span>New password (at least 6 characters)</span><input class="input" type="password" name="p1" autofocus></label>
      <label class="field"><span>Repeat new password</span><input class="input" type="password" name="p2"></label>
      <button class="btn primary lg" type="submit">Save and continue</button></div><div class="err-msg"></div></form></div></div>`;
    const f = root.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault(); const err = f.querySelector('.err-msg'); err.textContent = '';
      try {
        if (f.p1.value !== f.p2.value) throw new Error('Passwords do not match.');
        if (['admin123', 'manager123', 'cashier123'].includes(f.p1.value)) throw new Error('Choose a password different from the starting one.');
        await S.setPassword(u.id, f.p1.value); S.setSetting('pw_changed', '1'); shell(); route();
      } catch (x) { err.textContent = x.message; }
    };
  }

  function shell() {
    const u = S.user; const initials = (u.full_name || u.username).split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
    let nav = '', pendingGroup = null;
    NAV.forEach(n => { if (n.group) { pendingGroup = n.group; return; } if (n.perm && !S.can(n.perm)) return; if (isPhone() && !PHONE_IDS.includes(n.id)) return; if (pendingGroup) { nav += `<div class="nav-group">${pendingGroup}</div>`; pendingGroup = null; } nav += `<a href="#/${n.id}" data-nav="${n.id}">${icon(n.icon)}<span>${n.label}</span></a>`; });
    root.innerHTML = `<div class="shell"><aside class="side"><div class="logo">${UI.logoMark()}<div>${esc(S.setting('store_name'))}<div class="small" style="color:#7d8ba1;font-weight:400">Store Manager</div></div></div>
      <nav class="nav">${nav}</nav><div class="side-foot"><div>${S.setting('demo_data') === '1' ? '<span class="badge warn">Demo data</span> ' : ''}${window.Sync ? Sync.badge() : ''}</div><div style="margin-top:8px;color:#6f7f97">1 USD = ${(+S.setting('lbp_rate')).toLocaleString()} LBP</div></div></aside>
      <div class="side-backdrop" id="sideBack"></div><div class="main"><header class="topbar"><button class="btn sm menu-btn" id="menuBtn" aria-label="Menu">&#9776;</button><div class="crumbs" id="crumbs"></div><div class="spacer"></div>
      <button class="btn sm lang-btn" id="langBtn" title="Language">${I18N.lang === 'ar' ? 'English' : 'العربية'}</button>
      <button class="btn sm" id="lockBtn" title="Lock (Ctrl+L)">${icon('lock')} Lock</button>
      <div class="user-chip" id="userChip"><div class="avatar">${esc(initials)}</div><div><div style="font-weight:600;font-size:13px">${esc(u.full_name || u.username)}</div><div class="small muted">${esc(S.ROLES[u.role].label)}</div></div></div></header>
      <main class="content" id="content"></main></div></div>`;
    const shellEl = root.querySelector('.shell'), toggleMenu = on => shellEl.classList.toggle('menu-open', on);
    document.getElementById('menuBtn').onclick = () => toggleMenu(!shellEl.classList.contains('menu-open'));
    document.getElementById('sideBack').onclick = () => toggleMenu(false);
    root.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));
    document.getElementById('langBtn').onclick = () => { I18N.setLang(I18N.lang === 'ar' ? 'en' : 'ar'); shell(); route(); };
    document.getElementById('lockBtn').onclick = () => loginScreen('Session locked. Sign in again to continue.');
    document.getElementById('userChip').onclick = () => UI.modal({ title: 'My account', body: `<p><b>${esc(u.full_name)}</b> (${esc(u.username)}) · ${esc(S.ROLES[u.role].label)}</p><label class="field"><span>New password</span><input class="input" type="password" name="p1"></label><label class="field" style="margin-top:10px"><span>Repeat new password</span><input class="input" type="password" name="p2"></label><div class="err-msg"></div>`,
      actions: [{ label: 'Sign out', cls: 'danger', onClick: () => loginScreen() }, { label: 'Change password', cls: 'primary', onClick: async ov => { const d = UI.formData(ov); if (d.p1 !== d.p2) throw new Error('Passwords do not match.'); await S.setPassword(u.id, d.p1); S.setSetting('pw_changed', '1'); UI.toast('Password changed', 'ok'); } }] });
    resetLock();
  }
  function resetLock() {
    clearTimeout(lockTimer); const m = +S.setting('autolock_minutes') || 0;
    if (m > 0 && S.user) lockTimer = setTimeout(() => loginScreen('Locked after ' + m + ' minutes of inactivity.'), m * 60000);
  }
  ['mousemove', 'keydown', 'click'].forEach(ev => document.addEventListener(ev, () => { if (S.user) resetLockThrottled(); }, { passive: true }));
  let lastReset = 0; function resetLockThrottled() { if (Date.now() - lastReset > 5000) { lastReset = Date.now(); resetLock(); } }
  document.addEventListener('keydown', e => { if (e.ctrlKey && e.key.toLowerCase() === 'l' && S.user) { e.preventDefault(); loginScreen('Session locked.'); } });

  function route() {
    if (!S.user) return;
    const [path, query] = (location.hash.replace(/^#\/?/, '') || '').split('?');
    let id = path.split('/')[0] || (S.can('dashboard') ? 'dashboard' : 'pos');
    const navItem = NAV.find(n => n.id === id); const page = Pages[id];
    if (!page || (navItem && navItem.perm && !S.can(navItem.perm)) || (isPhone() && !PHONE_IDS.includes(id))) id = S.can('dashboard') ? 'dashboard' : 'pos';
    const params = Object.fromEntries(new URLSearchParams(query || '')); params.sub = path.split('/')[1];
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
    const item = NAV.find(n => n.id === id);
    document.getElementById('crumbs').innerHTML = esc(item ? item.label : '');
    const el = document.getElementById('content'); el.scrollTop = 0;
    try { Pages[id].render(el, params); } catch (e) { console.error(e); el.innerHTML = `<div class="empty">Something went wrong: ${esc(e.message)}</div>`; }
  }
  // never fail silently: show the problem and keep a log line for support
  const report = (m) => { const msg = (m && m.message) || String(m); if (/ResizeObserver/.test(msg)) return; UI.toast(msg, 'err'); if (window.desktop) window.desktop.log(msg + (m && m.stack ? '\n' + m.stack : '')); };
  window.addEventListener('unhandledrejection', e => report(e.reason));
  window.addEventListener('error', e => report(e.error || e.message));
  document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); } });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(() => { if (S.user && document.querySelector('.chart')) route(); }, 250); });
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  return { boot, route, go, loginScreen, shell };
})();
App.boot();
