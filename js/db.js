/* Data layer: SQLite (sql.js) in memory, persisted encrypted on disk by the desktop shell.
   Every record has a UUID id + created_at/updated_at so it can later sync to a server. */
window.DB = (function () {
  let SQL, db, saveTimer = null, wiped = false;
  const isDesktop = !!window.desktop;
  const LS_KEY = 'hammoud_store_db_v1';

  const SCHEMA = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, full_name TEXT, role TEXT NOT NULL,
    pass_hash TEXT NOT NULL, salt TEXT NOT NULL, active INTEGER DEFAULT 1, last_login TEXT, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY, sku TEXT UNIQUE, barcode TEXT, name TEXT NOT NULL, category_id TEXT REFERENCES categories(id),
    color TEXT, unit TEXT DEFAULT 'pcs', cost REAL DEFAULT 0, price REAL DEFAULT 0, qty REAL DEFAULT 0, min_stock REAL DEFAULT 0,
    active INTEGER DEFAULT 1, notes TEXT, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS partners(id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL, phone TEXT, address TEXT, notes TEXT,
    opening_balance REAL DEFAULT 0, active INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS sales(id TEXT PRIMARY KEY, number TEXT UNIQUE, date TEXT NOT NULL, customer_id TEXT REFERENCES partners(id),
    subtotal REAL, discount REAL DEFAULT 0, total REAL, paid REAL DEFAULT 0, cost_total REAL DEFAULT 0, payment_method TEXT,
    status TEXT DEFAULT 'posted', notes TEXT, user_id TEXT, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS sale_items(id TEXT PRIMARY KEY, sale_id TEXT REFERENCES sales(id), product_id TEXT REFERENCES products(id),
    name TEXT, qty REAL, price REAL, cost REAL, created_at TEXT);
  CREATE TABLE IF NOT EXISTS purchases(id TEXT PRIMARY KEY, number TEXT UNIQUE, date TEXT NOT NULL, supplier_id TEXT REFERENCES partners(id),
    total REAL, paid REAL DEFAULT 0, status TEXT DEFAULT 'posted', notes TEXT, user_id TEXT, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS purchase_items(id TEXT PRIMARY KEY, purchase_id TEXT REFERENCES purchases(id), product_id TEXT REFERENCES products(id),
    name TEXT, qty REAL, cost REAL, created_at TEXT);
  CREATE TABLE IF NOT EXISTS stock_moves(id TEXT PRIMARY KEY, date TEXT, product_id TEXT REFERENCES products(id), qty REAL, type TEXT,
    ref_id TEXT, ref_number TEXT, unit_cost REAL, note TEXT, user_id TEXT, created_at TEXT);
  CREATE TABLE IF NOT EXISTS cash_entries(id TEXT PRIMARY KEY, date TEXT NOT NULL, direction TEXT NOT NULL, amount REAL NOT NULL,
    account TEXT DEFAULT 'cash', category TEXT NOT NULL, partner_id TEXT, ref_id TEXT, ref_number TEXT, note TEXT, user_id TEXT, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY, ts TEXT, user_id TEXT, username TEXT, action TEXT, details TEXT);
  CREATE INDEX IF NOT EXISTS ix_sales_date ON sales(date);
  CREATE INDEX IF NOT EXISTS ix_si_sale ON sale_items(sale_id);
  CREATE INDEX IF NOT EXISTS ix_si_prod ON sale_items(product_id);
  CREATE INDEX IF NOT EXISTS ix_moves_prod ON stock_moves(product_id);
  CREATE INDEX IF NOT EXISTS ix_cash_date ON cash_entries(date);
  `;

  function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

  // browser preview fallback: IndexedDB (no size limit issues like localStorage)
  function idb(op, value) {
    return new Promise((res, rej) => {
      const r = indexedDB.open('hammoud_store', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onerror = () => rej(r.error);
      r.onsuccess = () => { const tx = r.result.transaction('kv', op === 'get' ? 'readonly' : 'readwrite'); const st = tx.objectStore('kv');
        const q = op === 'get' ? st.get(LS_KEY) : op === 'put' ? st.put(value, LS_KEY) : st.delete(LS_KEY);
        q.onsuccess = () => res(op === 'get' ? (q.result || null) : true); q.onerror = () => rej(q.error); };
    });
  }
  async function init() {
    SQL = await initSqlJs();
    let bytes = null;
    if (isDesktop) bytes = await window.desktop.loadDb();
    else bytes = await idb('get');
    db = bytes ? new SQL.Database(bytes) : new SQL.Database();
    db.run(SCHEMA); migrate();
    return !bytes; // true => fresh database
  }

  function all(sql, params = []) {
    const st = db.prepare(sql); st.bind(params); const rows = [];
    while (st.step()) rows.push(st.getAsObject());
    st.free(); return rows;
  }
  function one(sql, params = []) { return all(sql, params)[0] || null; }
  function val(sql, params = []) { const r = one(sql, params); return r ? Object.values(r)[0] : null; }
  function run(sql, params = []) { db.run(sql, params); scheduleSave(); }
  function tx(fn) {
    db.run('BEGIN');
    try { const r = fn(); db.run('COMMIT'); scheduleSave(); return r; }
    catch (e) { db.run('ROLLBACK'); throw e; }
  }
  function insert(table, obj) {
    const now = new Date().toISOString();
    const o = Object.assign({ id: uuid() }, obj);
    const cols = all(`PRAGMA table_info(${table})`).map(c => c.name);
    if (cols.includes('created_at') && !o.created_at) o.created_at = now;
    if (cols.includes('updated_at') && !o.updated_at) o.updated_at = now;
    const keys = Object.keys(o).filter(k => cols.includes(k));
    db.run(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`, keys.map(k => o[k] === undefined ? null : o[k]));
    scheduleSave();
    return o.id;
  }
  function update(table, id, obj) {
    const cols = all(`PRAGMA table_info(${table})`).map(c => c.name);
    const o = Object.assign({}, obj); if (cols.includes('updated_at')) o.updated_at = new Date().toISOString();
    const keys = Object.keys(o).filter(k => cols.includes(k) && k !== 'id');
    db.run(`UPDATE ${table} SET ${keys.map(k => k + '=?').join(',')} WHERE id=?`, [...keys.map(k => o[k]), id]);
    scheduleSave();
  }
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }

  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }
  async function saveNow() {
    clearTimeout(saveTimer); saveTimer = null; if (wiped) return;
    const bytes = db.export();
    if (isDesktop) await window.desktop.saveDb(bytes);
    else { try { await idb('put', bytes); } catch (e) { console.warn('save failed', e); } }
  }
  function exportBytes() { return db.export(); }
  function migrate() {
    const cols = all('PRAGMA table_info(sales)').map(c => c.name);
    if (!cols.includes('tax')) db.run('ALTER TABLE sales ADD COLUMN tax REAL DEFAULT 0');
    const pc = all('PRAGMA table_info(products)').map(c => c.name);
    const add = { name_ar: 'TEXT', description: 'TEXT', brand: 'TEXT', dim_length: 'REAL', dim_width: 'REAL', dim_height: 'REAL', dim_unit: "TEXT DEFAULT 'mm'", weight: 'REAL',
      location: 'TEXT', supplier_id: 'TEXT', image: 'TEXT', attrs: "TEXT DEFAULT '{}'", wholesale_price: 'REAL' };
    for (const [c, t] of Object.entries(add)) if (!pc.includes(c)) db.run(`ALTER TABLE products ADD COLUMN ${c} ${t}`);
    // tables without updated_at get it too, so sync can compare versions everywhere
    for (const t of ['sale_items', 'purchase_items', 'stock_moves']) { const c = all(`PRAGMA table_info(${t})`).map(x => x.name); if (!c.includes('updated_at')) db.run(`ALTER TABLE ${t} ADD COLUMN updated_at TEXT`); }
  }
  async function replaceWith(bytes) { db = new SQL.Database(bytes); db.run(SCHEMA); migrate(); await saveNow(); }
  async function wipe() { wiped = true; clearTimeout(saveTimer); if (isDesktop) await window.desktop.resetDb(); else await idb('delete'); }
  window.addEventListener('beforeunload', () => { if (saveTimer) saveNow(); });
  if (isDesktop && window.desktop.onBeforeClose) window.desktop.onBeforeClose(async () => { try { if (db) await saveNow(); } catch (e) { console.error(e); } window.desktop.readyToClose(); });

  return { init, all, one, val, run, tx, insert, update, uuid, saveNow, exportBytes, replaceWith, wipe, isDesktop, b64, unb64 };
})();
