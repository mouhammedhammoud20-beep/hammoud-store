/* Business logic. UI never writes SQL directly; a future server/mobile app can reuse these rules. */
window.S = (function () {
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => localDate();
  let currentUser = null;

  /* ---------- security ---------- */
  const enc = new TextEncoder();
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  async function hashPassword(password, saltHex) {
    const salt = saltHex || hex(crypto.getRandomValues(new Uint8Array(16)));
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 210000 }, key, 256);
    return { hash: hex(bits), salt };
  }
  const ROLES = {
    owner: { label: 'Owner / Admin', perms: ['*'] },
    manager: { label: 'Manager', perms: ['dashboard', 'sales', 'pos', 'inventory', 'purchases', 'partners', 'cash', 'reports', 'forecast', 'costs'] },
    cashier: { label: 'Cashier', perms: ['pos', 'sales', 'inventory', 'partners'] }
  };
  function can(perm) { if (!currentUser) return false; const p = ROLES[currentUser.role].perms; return p.includes('*') || p.includes(perm); }
  let failed = 0, lockUntil = 0;
  async function login(username, password) {
    if (Date.now() < lockUntil) throw new Error(`Too many attempts. Try again in ${Math.ceil((lockUntil - Date.now()) / 1000)}s.`);
    const u = DB.one('SELECT * FROM users WHERE username=? AND active=1', [username.trim().toLowerCase()]);
    const ok = u && (await hashPassword(password, u.salt)).hash === u.pass_hash;
    if (!ok) {
      failed++; if (failed >= 5) { lockUntil = Date.now() + 30000; failed = 0; }
      audit('login.failed', username); throw new Error('Wrong username or password.');
    }
    failed = 0; currentUser = u;
    DB.update('users', u.id, { last_login: new Date().toISOString() });
    audit('login', ''); return u;
  }
  function logout() { if (currentUser) audit('logout', ''); currentUser = null; }
  async function createUser({ username, full_name, role, password }) {
    if (!username || !password || password.length < 6) throw new Error('Username and a password of at least 6 characters are required.');
    if (DB.one('SELECT id FROM users WHERE username=?', [username.toLowerCase()])) throw new Error('This username already exists.');
    const h = await hashPassword(password);
    const id = DB.insert('users', { username: username.toLowerCase(), full_name, role, pass_hash: h.hash, salt: h.salt });
    audit('user.create', username); return id;
  }
  async function setPassword(userId, password) {
    if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');
    const h = await hashPassword(password); DB.update('users', userId, { pass_hash: h.hash, salt: h.salt }); audit('user.password', userId);
  }
  function audit(action, details) {
    DB.insert('audit_log', { ts: new Date().toISOString(), user_id: currentUser && currentUser.id, username: currentUser ? currentUser.username : '-', action, details: String(details || '') });
  }

  /* ---------- settings ---------- */
  const DEFAULTS = { store_name: 'Hammoud Group', store_tagline: 'Aluminium Accessories & Glass Fittings', store_phone: '+961 70 848 009',
    store_address: 'Main Road, Lebanon', currency: 'USD', lbp_rate: '89500', show_lbp: '1', receipt_footer: 'Thank you for your business! Goods sold are exchangeable within 7 days with receipt.',
    tax_rate: '11', vat_enabled: '0', logo: '', lang: 'en', custom_fields: '[]', invoice_prefix: 'INV-', purchase_prefix: 'PO-', default_margin: '40', autolock_minutes: '10', low_stock_default: '5',
    country_code: '961', wa_mode: 'web', wa_message: 'Hello {customer}, thank you for choosing {store}.\nInvoice {number} · {date}\n{items}\nTotal: {total}{balance}\n{store} · {phone}' };
  function vatOn() { return setting('vat_enabled') === '1'; }
  function setting(k) { const r = DB.one('SELECT value FROM settings WHERE key=?', [k]); return r ? r.value : DEFAULTS[k]; }
  function setSetting(k, v) { DB.run('INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at', [k, String(v), new Date().toISOString()]); }

  /* ---------- numbering ---------- */
  function nextNumber(table, prefix) {
    const year = new Date().getFullYear();
    const code = DB.val("SELECT value FROM meta WHERE key='device_code'"); // set when sync is on, so two PCs never make the same number
    const p = `${prefix}${year}-${code ? code + '-' : ''}`;
    // only numbers whose tail is digits (so INV-2026-A-00001 from another PC never counts as INV-2026-…)
    const last = DB.val(`SELECT MAX(CAST(substr(number, ?) AS INTEGER)) FROM ${table} WHERE substr(number, 1, ?) = ? AND substr(number, ?) <> '' AND substr(number, ?) NOT GLOB '*[^0-9]*'`, [p.length + 1, p.length, p, p.length + 1, p.length + 1]);
    const n = (+last || 0) + 1;
    return p + String(n).padStart(5, '0');
  }

  /* ---------- catalog ---------- */
  function categoryId(name) {
    if (!name) return null;
    const c = DB.one('SELECT id FROM categories WHERE name=?', [name]);
    return c ? c.id : DB.insert('categories', { name });
  }
  function saveProduct(p) {
    const num = v => v === '' || v == null || isNaN(+v) ? null : +v;
    const data = { name: String(p.name || '').trim(), sku: p.sku || null, barcode: p.barcode || null, category_id: categoryId(p.category), color: p.color || '', unit: p.unit || 'pcs',
      price: r2(p.price), min_stock: +p.min_stock || 0, notes: p.notes || '' };
    for (const k of ['name_ar', 'description', 'brand', 'location', 'dim_unit']) if (p[k] !== undefined) data[k] = String(p[k] || '').trim();
    for (const k of ['dim_length', 'dim_width', 'dim_height', 'weight', 'wholesale_price']) if (p[k] !== undefined) data[k] = num(p[k]);
    if (p.supplier !== undefined) data.supplier_id = p.supplier ? supplierId(p.supplier) : null; else if (p.supplier_id !== undefined) data.supplier_id = p.supplier_id || null;
    if (p.image !== undefined) data.image = p.image || null;
    if (p.attrs !== undefined) data.attrs = JSON.stringify(p.attrs || {});
    if (!data.name) throw new Error('Product name is required.');
    if (p.id) { if (p.cost !== undefined && can('costs')) data.cost = +p.cost; DB.update('products', p.id, data); audit('product.update', data.name); return p.id; }
    data.sku = data.sku || nextSku(); data.cost = +p.cost || 0; data.qty = 0;
    const id = DB.insert('products', data);
    if (+p.qty) adjustStock(id, +p.qty, 'Opening stock', 'opening');
    audit('product.create', data.name); return id;
  }
  function supplierId(name) {
    const n = String(name).trim(); if (!n) return null;
    const s = DB.one("SELECT id FROM partners WHERE type='supplier' AND lower(name)=lower(?)", [n]);
    return s ? s.id : savePartner({ type: 'supplier', name: n });
  }
  // admin-defined extra product fields (e.g. Glass type, Series, Origin)
  function customFields() { try { return JSON.parse(setting('custom_fields') || '[]'); } catch (e) { return []; } }
  function setCustomFields(list) { setSetting('custom_fields', JSON.stringify(list)); }
  function dims(p) { const v = [p.dim_length, p.dim_width, p.dim_height].filter(x => x != null && x !== ''); return v.length ? v.join(' × ') + ' ' + (p.dim_unit || 'mm') : ''; }
  function nextSku() { const n = DB.val("SELECT COUNT(*) FROM products") + 1; let s; let i = n; do { s = 'HM-' + String(i++).padStart(4, '0'); } while (DB.one('SELECT id FROM products WHERE sku=?', [s])); return s; }
  function adjustStock(productId, delta, note, type = 'adjust', date) {
    const p = DB.one('SELECT * FROM products WHERE id=?', [productId]);
    DB.tx(() => {
      DB.run('UPDATE products SET qty=qty+? WHERE id=?', [delta, productId]); // quantity comes from stock movements; not a product edit (keeps sync from overwriting cost/price)
      DB.insert('stock_moves', { date: date || today(), product_id: productId, qty: delta, type, unit_cost: p.cost, note, user_id: currentUser && currentUser.id });
    });
    audit('stock.' + type, `${p.name}: ${delta > 0 ? '+' : ''}${delta} (${note || ''})`);
  }

  /* ---------- partners ---------- */
  function savePartner(p) {
    const data = { type: p.type, name: (p.name || '').trim(), phone: p.phone || '', address: p.address || '', notes: p.notes || '', opening_balance: +p.opening_balance || 0 };
    if (!data.name) throw new Error('Name is required.');
    if (p.id) { DB.update('partners', p.id, data); return p.id; }
    return DB.insert('partners', data);
  }
  function partnerBalance(id) {
    const p = DB.one('SELECT * FROM partners WHERE id=?', [id]);
    if (!p) return 0;
    if (p.type === 'customer') {
      const due = DB.val('SELECT COALESCE(SUM(total-paid),0) FROM sales WHERE customer_id=? AND status=\'posted\'', [id]);
      const pay = DB.val("SELECT COALESCE(SUM(amount),0) FROM cash_entries WHERE partner_id=? AND category='Customer payment'", [id]);
      return r2(p.opening_balance + due - pay);
    }
    const due = DB.val('SELECT COALESCE(SUM(total-paid),0) FROM purchases WHERE supplier_id=? AND status=\'posted\'', [id]);
    const pay = DB.val("SELECT COALESCE(SUM(amount),0) FROM cash_entries WHERE partner_id=? AND category='Supplier payment'", [id]);
    return r2(p.opening_balance + due - pay);
  }
  function deletePartner(id) {
    const p = DB.one('SELECT * FROM partners WHERE id=?', [id]);
    if (!p) throw new Error('Not found.');
    if (p.type === 'customer' && p.name === 'Walk-in Customer') throw new Error('The Walk-in Customer is used for cash sales and cannot be deleted.');
    const bal = partnerBalance(id);
    if (Math.abs(bal) > 0.005) throw new Error((p.type === 'customer' ? (bal > 0 ? 'This customer still owes ' : 'This customer has a credit of ') : (bal > 0 ? 'You still owe this supplier ' : 'This supplier owes you ')) + '$' + Math.abs(bal).toFixed(2) + '. Settle the balance first, then delete.');
    DB.update('partners', id, { active: 0 });
    audit('partner.delete', p.name);
  }
  function walkInId() {
    const w = DB.one("SELECT id FROM partners WHERE type='customer' AND name='Walk-in Customer'");
    return w ? w.id : savePartner({ type: 'customer', name: 'Walk-in Customer' });
  }

  /* ---------- sales ---------- */
  function createSale({ date, customer_id, items, discount = 0, paid, payment_method = 'cash', notes = '' }, opts = {}) {
    if (!items || !items.length) throw new Error('Add at least one product.');
    for (const i of items) if (!(+i.qty > 0) || !(+i.price >= 0)) throw new Error('Each line needs a quantity above zero and a price of zero or more.');
    const subtotal = r2(items.reduce((s, i) => s + i.qty * i.price, 0));
    const taxable = r2(subtotal - (+discount || 0));
    const tax = vatOn() ? r2(taxable * (+setting('tax_rate') || 0) / 100) : 0;
    const total = r2(taxable + tax);
    if (taxable < 0) throw new Error('Discount is larger than the subtotal.');
    if (paid !== undefined && !(+paid >= 0)) throw new Error('Amount received must be zero or more.');
    const paidAmt = r2(paid === undefined ? total : Math.min(+paid, total));
    if (paidAmt < total && (!customer_id || customer_id === walkInId())) throw new Error('Credit sales need a named customer (not walk-in).');
    if (!opts.allowNegative) for (const i of items) {
      if (!i.product_id) continue;   // custom line: not in Inventory
      const p = DB.one('SELECT qty,name FROM products WHERE id=?', [i.product_id]);
      if (p.qty < i.qty - 1e-9) throw new Error(`Not enough stock for ${p.name} (available ${p.qty}).`);
    }
    const d = date || today();
    const number = opts.number || nextNumber('sales', setting('invoice_prefix'));
    let saleId;
    DB.tx(() => {
      let costTotal = 0;
      saleId = DB.insert('sales', { number, date: d, customer_id: customer_id || walkInId(), subtotal, discount: r2(discount), tax, total, paid: paidAmt, payment_method, notes, user_id: currentUser && currentUser.id, created_at: opts.created_at });
      for (const i of items) {
        if (!i.product_id) {   // custom line (service / not in Inventory): no stock move
          const c = r2(+i.cost || 0); costTotal += c * i.qty;
          DB.insert('sale_items', { sale_id: saleId, product_id: null, name: String(i.name || 'Item'), qty: i.qty, price: r2(i.price), cost: c });
          continue;
        }
        const p = DB.one('SELECT * FROM products WHERE id=?', [i.product_id]);
        costTotal += p.cost * i.qty;
        DB.insert('sale_items', { sale_id: saleId, product_id: p.id, name: p.name, qty: i.qty, price: r2(i.price), cost: p.cost });
        DB.run('UPDATE products SET qty=qty-? WHERE id=?', [i.qty, p.id]);
        DB.insert('stock_moves', { date: d, product_id: p.id, qty: -i.qty, type: 'sale', ref_id: saleId, ref_number: number, unit_cost: p.cost, user_id: currentUser && currentUser.id });
      }
      DB.run('UPDATE sales SET cost_total=?, updated_at=? WHERE id=?', [r2(costTotal), new Date().toISOString(), saleId]);
      if (paidAmt > 0) DB.insert('cash_entries', { date: d, direction: 'in', amount: paidAmt, account: payment_method === 'card' || payment_method === 'transfer' ? 'bank' : 'cash', category: 'Sale', partner_id: customer_id, ref_id: saleId, ref_number: number, note: 'Payment for ' + number, user_id: currentUser && currentUser.id });
    });
    if (!opts.silent) audit('sale.create', `${number} total ${total}`);
    return saleId;
  }
  function cancelSale(id) {
    const s = DB.one('SELECT * FROM sales WHERE id=?', [id]);
    if (!s || s.status !== 'posted') throw new Error('Invoice already cancelled.');
    DB.tx(() => {
      for (const i of DB.all('SELECT * FROM sale_items WHERE sale_id=? AND product_id IS NOT NULL', [id])) {
        DB.run('UPDATE products SET qty=qty+? WHERE id=?', [i.qty, i.product_id]);
        DB.insert('stock_moves', { date: today(), product_id: i.product_id, qty: i.qty, type: 'return', ref_id: id, ref_number: s.number, unit_cost: i.cost, note: 'Invoice cancelled', user_id: currentUser.id });
      }
      if (s.paid > 0) DB.insert('cash_entries', { date: today(), direction: 'out', amount: s.paid, account: 'cash', category: 'Refund', partner_id: s.customer_id, ref_id: id, ref_number: s.number, note: 'Refund for cancelled ' + s.number, user_id: currentUser.id });
      DB.run("UPDATE sales SET status='cancelled', updated_at=? WHERE id=?", [new Date().toISOString(), id]);
    });
    audit('sale.cancel', s.number);
  }
  function cancelQuote(id) {
    const s = DB.one('SELECT * FROM sales WHERE id=?', [id]);
    if (!s || s.status !== 'quote') throw new Error('Only an open quotation can be cancelled.');
    DB.run("UPDATE sales SET status='quote_cancelled', updated_at=? WHERE id=?", [new Date().toISOString(), id]);
    audit('quote.cancel', s.number);
  }
  // Work out what returning some items takes off an invoice (its share of discount and VAT included).
  function returnPreview(id, lines) {
    const s = DB.one('SELECT * FROM sales WHERE id=?', [id]);
    if (!s || s.status !== 'posted') throw new Error('Only a confirmed invoice can take returns.');
    const items = DB.all('SELECT * FROM sale_items WHERE sale_id=?', [id]);
    const ret = []; let retSub = 0, retCost = 0;
    for (const l of lines || []) {
      const q = +l.qty || 0; if (!q) continue;
      const it = items.find(i => i.id === l.item_id); if (!it) throw new Error('Line not found on this invoice.');
      if (q < 0 || q > it.qty + 1e-9) throw new Error(`You can return at most ${it.qty} of ${it.name}.`);
      ret.push({ it, q }); retSub += q * it.price; retCost += q * it.cost;
    }
    if (!ret.length) throw new Error('Enter how many of each item came back.');
    const all = items.every(i => { const r = ret.find(x => x.it.id === i.id); return r && r.q >= i.qty - 1e-9; });
    const sub = r2(s.subtotal - retSub);
    const disc = s.subtotal > 0 ? r2(s.discount * sub / s.subtotal) : 0;
    const rate = s.subtotal - s.discount > 0 ? (s.tax || 0) / (s.subtotal - s.discount) : 0;
    const tax = r2((sub - disc) * rate); const total = r2(sub - disc + tax);
    return { s, ret, all, subtotal: sub, discount: disc, tax, total, costTotal: r2(Math.max((s.cost_total || 0) - retCost, 0)), value: r2(s.total - total), excess: r2(Math.max(s.paid - total, 0)) };
  }
  function returnItems(id, lines, { refund = true, account = 'cash' } = {}) {
    const pv = returnPreview(id, lines); const s = pv.s; const now = new Date().toISOString(); const d = today();
    const walkIn = s.customer_id === walkInId();
    const giveBack = pv.excess > 0.005 && (refund || walkIn) ? pv.excess : 0;
    const note = 'Returned ' + d + ': ' + pv.ret.map(r => `${r.q} × ${r.it.name}`).join(', ') + (giveBack ? ` (refunded $${giveBack.toFixed(2)})` : pv.excess > 0.005 ? ` ($${pv.excess.toFixed(2)} kept as credit)` : '');
    DB.tx(() => {
      for (const { it, q } of pv.ret) {
        if (it.product_id) {   // custom line: nothing goes back to stock
          DB.run('UPDATE products SET qty=qty+? WHERE id=?', [q, it.product_id]);
          DB.insert('stock_moves', { date: d, product_id: it.product_id, qty: q, type: 'return', ref_id: id, ref_number: s.number, unit_cost: it.cost, note: 'Returned from invoice', user_id: currentUser && currentUser.id });
        }
        if (it.qty - q <= 1e-9 && !pv.all) DB.run('DELETE FROM sale_items WHERE id=?', [it.id]); else DB.run('UPDATE sale_items SET qty=? WHERE id=?', [r2(it.qty - q), it.id]);
      }
      if (giveBack) DB.insert('cash_entries', { date: d, direction: 'out', amount: giveBack, account, category: 'Refund', partner_id: s.customer_id, ref_id: id, ref_number: s.number, note: 'Refund for items returned on ' + s.number, user_id: currentUser && currentUser.id });
      DB.run('UPDATE sales SET subtotal=?, discount=?, tax=?, total=?, cost_total=?, paid=?, status=?, notes=?, updated_at=? WHERE id=?',
        [pv.subtotal, pv.discount, pv.tax, pv.total, pv.costTotal, r2(s.paid - giveBack), pv.all && s.paid - giveBack < 0.005 ? 'cancelled' : 'posted', ((s.notes ? s.notes + '\n' : '') + note), now, id]);
    });
    audit('sale.return', `${s.number}: ${note}`);
    return { refunded: giveBack, credit: r2(pv.excess - giveBack), value: pv.value, all: pv.all };
  }
  function saleDetail(id) {
    const s = DB.one('SELECT s.*, p.name customer, p.phone customer_phone, p.address customer_address, u.full_name cashier FROM sales s LEFT JOIN partners p ON p.id=s.customer_id LEFT JOIN users u ON u.id=s.user_id WHERE s.id=?', [id]);
    if (s) s.items = DB.all('SELECT * FROM sale_items WHERE sale_id=?', [id]);
    return s;
  }

  /* ---------- purchases ---------- */
  function createPurchase({ date, supplier_id, items, paid, notes = '' }, opts = {}) {
    if (!supplier_id) throw new Error('Choose a supplier.');
    if (!items || !items.length) throw new Error('Add at least one product.');
    for (const i of items) if (!(+i.qty > 0) || !(+i.cost >= 0)) throw new Error('Each line needs a quantity above zero and a cost of zero or more.');
    const total = r2(items.reduce((s, i) => s + i.qty * i.cost, 0));
    if (paid !== undefined && !(+paid >= 0)) throw new Error('Amount paid must be zero or more.');
    const paidAmt = r2(paid === undefined ? total : Math.min(+paid, total));
    const d = date || today();
    const number = opts.number || nextNumber('purchases', setting('purchase_prefix'));
    let pid;
    DB.tx(() => {
      pid = DB.insert('purchases', { number, date: d, supplier_id, total, paid: paidAmt, notes, user_id: currentUser && currentUser.id });
      for (const i of items) {
        const p = DB.one('SELECT * FROM products WHERE id=?', [i.product_id]);
        // weighted average cost
        const oldQ = Math.max(p.qty, 0);
        const newCost = oldQ + i.qty > 0 ? (oldQ * p.cost + i.qty * i.cost) / (oldQ + i.qty) : i.cost;
        DB.insert('purchase_items', { purchase_id: pid, product_id: p.id, name: p.name, qty: i.qty, cost: i.cost });
        DB.run('UPDATE products SET qty=qty+?, cost=?, updated_at=? WHERE id=?', [i.qty, newCost, new Date().toISOString(), p.id]);
        DB.insert('stock_moves', { date: d, product_id: p.id, qty: i.qty, type: 'purchase', ref_id: pid, ref_number: number, unit_cost: i.cost, user_id: currentUser && currentUser.id });
      }
      if (paidAmt > 0) DB.insert('cash_entries', { date: d, direction: 'out', amount: paidAmt, account: 'cash', category: 'Purchase', partner_id: supplier_id, ref_id: pid, ref_number: number, note: 'Payment for ' + number, user_id: currentUser && currentUser.id });
    });
    if (!opts.silent) audit('purchase.create', `${number} total ${total}`);
    return pid;
  }

  function cancelPurchase(id) {
    const pu = DB.one('SELECT * FROM purchases WHERE id=?', [id]);
    if (!pu || pu.status !== 'posted') throw new Error('Purchase already cancelled.');
    DB.tx(() => {
      for (const i of DB.all('SELECT * FROM purchase_items WHERE purchase_id=?', [id])) {
        const p = DB.one('SELECT * FROM products WHERE id=?', [i.product_id]);
        if (p) {
          // undo the weighted average this purchase made
          const restQ = p.qty - i.qty;
          const cost = restQ > 0 ? Math.max((p.qty * p.cost - i.qty * i.cost) / restQ, 0) : p.cost;
          DB.run('UPDATE products SET qty=qty-?, cost=?, updated_at=? WHERE id=?', [i.qty, cost, new Date().toISOString(), p.id]);
        }
        DB.insert('stock_moves', { date: today(), product_id: i.product_id, qty: -i.qty, type: 'purchase_cancel', ref_id: id, ref_number: pu.number, unit_cost: i.cost, note: 'Purchase cancelled', user_id: currentUser && currentUser.id });
      }
      if (pu.paid > 0) DB.insert('cash_entries', { date: today(), direction: 'in', amount: pu.paid, account: 'cash', category: 'Purchase cancelled', partner_id: pu.supplier_id, ref_id: id, ref_number: pu.number, note: 'Money back for cancelled ' + pu.number, user_id: currentUser && currentUser.id });
      DB.run("UPDATE purchases SET status='cancelled', updated_at=? WHERE id=?", [new Date().toISOString(), id]);
    });
    audit('purchase.cancel', pu.number);
  }

  function editPurchase(id, { date, supplier_id, items, paid, notes = '', account }) {
    const pu = DB.one('SELECT * FROM purchases WHERE id=?', [id]);
    if (!pu || pu.status !== 'posted') throw new Error('Only a confirmed purchase can be edited.');
    if (!supplier_id) throw new Error('Choose a supplier.');
    if (!items || !items.length) throw new Error('Add at least one product.');
    for (const i of items) if (!(+i.qty > 0) || !(+i.cost >= 0)) throw new Error('Each line needs a quantity above zero and a cost of zero or more.');
    if (paid !== undefined && !(+paid >= 0)) throw new Error('Amount paid must be zero or more.');
    const total = r2(items.reduce((s, i) => s + i.qty * i.cost, 0));
    const paidAmt = r2(paid === undefined ? total : Math.min(+paid, total));
    const d = date || pu.date; const now = () => new Date().toISOString();
    DB.tx(() => {
      // 1. undo what the old lines did to stock and average cost
      for (const i of DB.all('SELECT * FROM purchase_items WHERE purchase_id=?', [id])) {
        const p = DB.one('SELECT * FROM products WHERE id=?', [i.product_id]);
        if (p) { const restQ = p.qty - i.qty; const cost = restQ > 0 ? Math.max((p.qty * p.cost - i.qty * i.cost) / restQ, 0) : p.cost;
          DB.run('UPDATE products SET qty=qty-?, cost=?, updated_at=? WHERE id=?', [i.qty, cost, now(), p.id]); }
      }
      DB.run("DELETE FROM stock_moves WHERE ref_id=? AND type='purchase'", [id]);
      DB.run('DELETE FROM purchase_items WHERE purchase_id=?', [id]);
      // 2. apply the corrected lines
      for (const i of items) {
        const p = DB.one('SELECT * FROM products WHERE id=?', [i.product_id]);
        const oldQ = Math.max(p.qty, 0); const newCost = oldQ + i.qty > 0 ? (oldQ * p.cost + i.qty * i.cost) / (oldQ + i.qty) : i.cost;
        DB.insert('purchase_items', { purchase_id: id, product_id: p.id, name: p.name, qty: i.qty, cost: i.cost });
        DB.run('UPDATE products SET qty=qty+?, cost=?, updated_at=? WHERE id=?', [i.qty, newCost, now(), p.id]);
        DB.insert('stock_moves', { date: d, product_id: p.id, qty: i.qty, type: 'purchase', ref_id: id, ref_number: pu.number, unit_cost: i.cost, user_id: currentUser && currentUser.id });
      }
      DB.run('UPDATE purchases SET date=?, supplier_id=?, total=?, paid=?, notes=?, updated_at=? WHERE id=?', [d, supplier_id, total, paidAmt, notes, now(), id]);
      // 3. the payment made with it
      const pays = DB.all("SELECT * FROM cash_entries WHERE ref_id=? AND category='Purchase' ORDER BY created_at", [id]);
      const acct = account || (pays[0] && pays[0].account) || 'cash';
      pays.slice(paidAmt > 0 ? 1 : 0).forEach(c => DB.run('DELETE FROM cash_entries WHERE id=?', [c.id]));
      if (paidAmt > 0) {
        if (pays[0]) DB.run('UPDATE cash_entries SET date=?, amount=?, account=?, partner_id=?, updated_at=? WHERE id=?', [d, paidAmt, acct, supplier_id, now(), pays[0].id]);
        else DB.insert('cash_entries', { date: d, direction: 'out', amount: paidAmt, account: acct, category: 'Purchase', partner_id: supplier_id, ref_id: id, ref_number: pu.number, note: 'Payment for ' + pu.number, user_id: currentUser && currentUser.id });
      }
    });
    audit('purchase.edit', `${pu.number} total ${pu.total} -> ${total}`);
  }

  /* ---------- cash ---------- */
  const EXPENSE_CATS = ['Rent', 'Salaries', 'Electricity', 'Generator', 'Transport & Fuel', 'Maintenance', 'Telecom & Internet', 'Taxes & Fees', 'Other expense'];
  const INCOME_CATS = ['Other income'];
  const EQUITY_CATS = ['Owner deposit', 'Owner withdrawal'];
  function vatPayable() { return r2(DB.val("SELECT COALESCE(SUM(tax),0) FROM sales WHERE status='posted'") - DB.val("SELECT COALESCE(SUM(amount),0) FROM cash_entries WHERE category='VAT payment'")); }
  function addCash(e) {
    if (!(+e.amount > 0)) throw new Error('Amount must be greater than zero.');
    const id = DB.insert('cash_entries', { date: e.date || today(), direction: e.direction, amount: r2(e.amount), account: e.account || 'cash', category: e.category, partner_id: e.partner_id || null, note: e.note || '', user_id: currentUser && currentUser.id });
    audit('cash.' + e.direction, `${e.category} ${e.amount}`); return id;
  }
  // A cash book line typed by hand (a payment, an expense, money in) can be corrected or removed.
  // Lines made by an invoice, a purchase or a refund are changed from that document instead.
  function cashEditable(c) { return !!c && !c.ref_id && c.category !== 'Transfer'; }
  function updateCash(id, e) {
    const c = DB.one('SELECT * FROM cash_entries WHERE id=?', [id]);
    if (!cashEditable(c)) throw new Error('This line comes from an invoice or a purchase. Change it there.');
    if (!(+e.amount > 0)) throw new Error('Amount must be greater than zero.');
    const n = { date: e.date || c.date, amount: r2(e.amount), account: e.account === 'bank' ? 'bank' : 'cash', note: e.note != null ? e.note : c.note };
    DB.update('cash_entries', id, n);
    audit('cash.edit', `${c.category} ${c.amount} → ${n.amount}${n.date !== c.date ? ' (' + c.date + ' → ' + n.date + ')' : ''}`);
  }
  function deleteCash(id) {
    const c = DB.one('SELECT * FROM cash_entries WHERE id=?', [id]);
    if (!cashEditable(c)) throw new Error('This line comes from an invoice or a purchase. Change it there.');
    DB.run('DELETE FROM cash_entries WHERE id=?', [id]);
    audit('cash.delete', `${c.category} ${c.amount} on ${c.date}`);
  }
  function cashBalance(asOf, account) {
    let q = "SELECT COALESCE(SUM(CASE WHEN direction='in' THEN amount ELSE -amount END),0) FROM cash_entries WHERE date<=?"; const p = [asOf || '9999'];
    if (account) { q += ' AND account=?'; p.push(account); }
    return r2(DB.val(q, p));
  }

  /* ---------- reports ---------- */
  function pnl(from, to) {
    const rev = DB.one("SELECT COALESCE(SUM(subtotal),0) gross, COALESCE(SUM(discount),0) disc, COALESCE(SUM(total-COALESCE(tax,0)),0) net, COALESCE(SUM(COALESCE(tax,0)),0) vat, COALESCE(SUM(cost_total),0) cogs, COUNT(*) n FROM sales WHERE status='posted' AND date BETWEEN ? AND ?", [from, to]);
    const exp = DB.all(`SELECT category, SUM(amount) amount FROM cash_entries WHERE direction='out' AND category IN (${EXPENSE_CATS.map(() => '?').join(',')}) AND date BETWEEN ? AND ? GROUP BY category ORDER BY amount DESC`, [...EXPENSE_CATS, from, to]);
    const otherIncome = DB.val("SELECT COALESCE(SUM(amount),0) FROM cash_entries WHERE direction='in' AND category='Other income' AND date BETWEEN ? AND ?", [from, to]);
    const setupEnd = setting('opening_stock_until') || ''; // corrections up to this date are opening stock (capital), not profit
    const adjLoss = -DB.val("SELECT COALESCE(SUM(qty*unit_cost),0) FROM stock_moves WHERE type='adjust' AND date BETWEEN ? AND ? AND date > ?", [from, to, setupEnd]);
    const totalExp = r2(exp.reduce((s, e) => s + e.amount, 0));
    const gross = r2(rev.net - rev.cogs);
    return { revenue: r2(rev.gross), discounts: r2(rev.disc), netRevenue: r2(rev.net), cogs: r2(rev.cogs), grossProfit: gross, grossMargin: rev.net ? gross / rev.net : 0,
      expenses: exp, totalExpenses: totalExp, otherIncome: r2(otherIncome), stockAdjustments: r2(adjLoss), invoices: rev.n,
      netProfit: r2(gross - totalExp + otherIncome - adjLoss), netMargin: rev.net ? (gross - totalExp + otherIncome - adjLoss) / rev.net : 0 };
  }
  function receivables() { return r2(DB.all("SELECT id FROM partners WHERE type='customer'").reduce((s, p) => s + Math.max(partnerBalance(p.id), 0), 0)); }
  function payables() { return r2(DB.all("SELECT id FROM partners WHERE type='supplier'").reduce((s, p) => s + Math.max(partnerBalance(p.id), 0), 0)); }
  // money we owe customers (they paid more than they owe) and money suppliers owe us (we paid in advance)
  function customerCredits() { return r2(DB.all("SELECT id FROM partners WHERE type='customer'").reduce((s, p) => s + Math.max(-partnerBalance(p.id), 0), 0)); }
  function supplierAdvances() { return r2(DB.all("SELECT id FROM partners WHERE type='supplier'").reduce((s, p) => s + Math.max(-partnerBalance(p.id), 0), 0)); }
  // archived products still sitting on the shelf are still owned, so they count too
  function inventoryValue() { return r2(DB.val('SELECT COALESCE(SUM(CASE WHEN qty>0 THEN qty*cost ELSE 0 END),0) FROM products')); }
  function balanceSheet() {
    const y = new Date().getFullYear();
    const cash = cashBalance(null, 'cash'), bank = cashBalance(null, 'bank');
    const rec = receivables(), adv = supplierAdvances(), inv = inventoryValue(), pay = payables(), cred = customerCredits(), vat = vatPayable();
    const assets = r2(cash + bank + rec + adv + inv), liabilities = r2(pay + cred + vat);
    // equity is built from the records, not taken as "whatever is left", so a gap shows up instead of hiding
    const ownerCash = DB.val("SELECT COALESCE(SUM(CASE WHEN category='Owner deposit' THEN amount WHEN category='Owner withdrawal' THEN -amount ELSE 0 END),0) FROM cash_entries");
    const openingStock = DB.val("SELECT COALESCE(SUM(qty*unit_cost),0) FROM stock_moves WHERE type IN ('opening','import') OR (type='adjust' AND date <= ?)", [setting('opening_stock_until') || '']);
    const openingBalances = DB.val("SELECT COALESCE(SUM(CASE WHEN type='customer' THEN opening_balance ELSE -opening_balance END),0) FROM partners");
    const capital = r2(ownerCash + openingStock + openingBalances);
    const allTime = pnl('0000-01-01', '9999-12-31').netProfit, cy = pnl(`${y}-01-01`, `${y}-12-31`).netProfit;
    const equity = r2(capital + allTime);
    const difference = r2(assets - liabilities - equity);
    const tolerance = Math.max(5, Math.abs(assets) * 0.002); // cents of rounding add up over many invoices
    return { cash, bank, receivables: rec, supplierAdvances: adv, inventory: inv, assets, payables: pay, customerCredits: cred, vat, liabilities, capital, openingStock: r2(openingStock),
      currentYear: cy, previousYears: r2(allTime - cy), equity, difference, balanced: Math.abs(difference) <= tolerance };
  }
  function monthly(months = 12) {
    const out = []; const d = new Date(); d.setDate(1);
    for (let i = months - 1; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const from = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-01`;
      const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      const to = from.slice(0, 8) + String(last).padStart(2, '0');
      const p = pnl(from, to);
      const cin = DB.val("SELECT COALESCE(SUM(amount),0) FROM cash_entries WHERE direction='in' AND date BETWEEN ? AND ?", [from, to]);
      const cout = DB.val("SELECT COALESCE(SUM(amount),0) FROM cash_entries WHERE direction='out' AND date BETWEEN ? AND ?", [from, to]);
      out.push({ key: from.slice(0, 7), label: m.toLocaleString(I18N.locale(), { month: 'short' }) + (m.getMonth() === 0 || i === months - 1 ? ' ' + String(m.getFullYear()).slice(2) : ''), from, to, ...p, cashIn: r2(cin), cashOut: r2(cout), partial: i === 0, daysInMonth: last });
    }
    return out;
  }
  function forecast() {
    const hist = monthly(7); const cur = hist[hist.length - 1]; const full = hist.slice(0, -1).filter(m => m.invoices > 0);
    const n = full.length; const xs = full.map((_, i) => i);
    function trend(key) {
      if (n < 2) return { slope: 0, base: n ? full[0][key] : 0 };
      const mx = xs.reduce((a, b) => a + b) / n, my = full.reduce((a, m) => a + m[key], 0) / n;
      const slope = xs.reduce((a, x, i) => a + (x - mx) * (full[i][key] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
      return { slope, base: my - slope * mx };
    }
    const tr = trend('netRevenue'), tg = trend('grossProfit'), te = trend('totalExpenses');
    const dayOfMonth = new Date().getDate();
    const curProjRev = r2(cur.netRevenue / dayOfMonth * cur.daysInMonth);
    const curProjGross = r2(cur.grossProfit / dayOfMonth * cur.daysInMonth);
    const avgExp = full.length ? full.reduce((a, m) => a + m.totalExpenses, 0) / full.length : 0;
    const next = [];
    for (let k = 1; k <= 3; k++) {
      const x = n - 1 + k + 1; const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + k);
      const rev = Math.max(0, tr.base + tr.slope * x), gp = Math.max(0, tg.base + tg.slope * x), ex = Math.max(avgExp, te.base + te.slope * x);
      next.push({ label: d.toLocaleString(I18N.locale(), { month: 'short', year: '2-digit' }), revenue: r2(rev), gross: r2(gp), expenses: r2(ex), net: r2(gp - ex), low: r2((gp - ex) - 0.06 * rev), high: r2((gp - ex) + 0.06 * rev) });
    }
    const stock = DB.one('SELECT COALESCE(SUM(qty*price),0) retail, COALESCE(SUM(qty*cost),0) cost FROM products WHERE qty>0 AND active=1');
    // reorder suggestions: velocity over last 60 days
    const since = localDate(new Date(Date.now() - 60 * 864e5));
    const velocity = DB.all(`SELECT p.id, p.name, p.sku, p.qty, p.cost, p.price, p.unit, COALESCE(SUM(si.qty),0)/60.0 perDay
      FROM products p LEFT JOIN sale_items si ON si.product_id=p.id AND si.sale_id IN (SELECT id FROM sales WHERE date>=? AND status='posted')
      WHERE p.active=1 GROUP BY p.id HAVING perDay>0 ORDER BY (p.qty/perDay) ASC LIMIT 15`, [since]);
    velocity.forEach(v => { v.daysLeft = v.qty / v.perDay; v.suggest = Math.max(0, Math.ceil(v.perDay * 45 - v.qty)); });
    return { history: full, current: { ...cur, projectedRevenue: curProjRev, projectedGross: curProjGross, projectedNet: r2(curProjGross - Math.max(avgExp, cur.totalExpenses)) }, next,
      stockRetail: r2(stock.retail), stockCost: r2(stock.cost), stockPotential: r2(stock.retail - stock.cost), velocity, avgExpenses: r2(avgExp) };
  }

  /* ---------- encrypted backup ---------- */
  async function backupKey(password, salt) {
    const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  // HBK2 backup = database + product photos, encrypted together. HBK1 (older backups, database only) can still be restored.
  async function makeBackup(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const dbBytes = DB.exportBytes();
    let photos = {};
    if (window.desktop && window.desktop.imagesAll) { const r = await window.desktop.imagesAll(); if (r && r.error) throw new Error(r.error); photos = r || {}; }
    const photoJson = enc.encode(JSON.stringify(Object.fromEntries(Object.entries(photos).map(([k, v]) => [k, DB.b64(v)]))));
    const plain = new Uint8Array(4 + dbBytes.length + photoJson.length);
    new DataView(plain.buffer).setUint32(0, dbBytes.length); plain.set(dbBytes, 4); plain.set(photoJson, 4 + dbBytes.length);
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await backupKey(password, salt), plain));
    const out = new Uint8Array(4 + 16 + 12 + data.length); out.set(enc.encode('HBK2')); out.set(salt, 4); out.set(iv, 20); out.set(data, 32);
    audit('backup.create', Object.keys(photos).length + ' photos'); return out;
  }
  async function restoreBackup(bytes, password) {
    const kind = new TextDecoder().decode(bytes.slice(0, 4));
    if (kind !== 'HBK1' && kind !== 'HBK2') throw new Error('This is not a Hammoud backup file.');
    let plain;
    try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(20, 32) }, await backupKey(password, bytes.slice(4, 20)), bytes.slice(32))); }
    catch (e) { throw new Error('Wrong backup password or damaged file.'); }
    if (kind === 'HBK1') return DB.replaceWith(plain);
    const n = new DataView(plain.buffer, plain.byteOffset).getUint32(0);
    const photos = JSON.parse(new TextDecoder().decode(plain.subarray(4 + n)) || '{}');
    if (window.desktop && window.desktop.imagesRestore && Object.keys(photos).length) {
      const r = await window.desktop.imagesRestore(Object.fromEntries(Object.entries(photos).map(([k, v]) => [k, DB.unb64(v)]))); if (r && r.error) throw new Error(r.error);
    }
    await DB.replaceWith(plain.slice(4, 4 + n));
  }

  return { DEFAULTS, r2, today, hashPassword, ROLES, can, login, logout, createUser, setPassword, audit, get user() { return currentUser; }, set user(u) { currentUser = u; },
    setting, setSetting, customFields, setCustomFields, dims, supplierId, vatOn, vatPayable, DEFAULTS, nextNumber, categoryId, saveProduct, adjustStock, savePartner, partnerBalance, walkInId,
    createSale, cancelSale, cancelQuote, returnPreview, returnItems, saleDetail, createPurchase, cancelPurchase, editPurchase, deletePartner, EXPENSE_CATS, INCOME_CATS, EQUITY_CATS, addCash, cashEditable, updateCash, deleteCash, cashBalance,
    pnl, receivables, payables, customerCredits, supplierAdvances, inventoryValue, localDate, balanceSheet, monthly, forecast, makeBackup, restoreBackup };
})();
