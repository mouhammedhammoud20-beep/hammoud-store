Pages.pos = {
  cart: [], customer: null, discount: 0, cat: '', q: '', fromQuote: null,
  render(el) {
    const self = this; const { esc, money, qty, icon } = UI;
    const cats = DB.all('SELECT c.id, c.name, COUNT(p.id) n FROM categories c JOIN products p ON p.category_id=c.id AND p.active=1 GROUP BY c.id ORDER BY c.name');
    const customers = DB.all("SELECT id,name FROM partners WHERE type='customer' AND active=1 ORDER BY name='Walk-in Customer' DESC, name");
    if (!this.customer) this.customer = S.walkInId();
    el.innerHTML = `<div class="pos"><div class="pos-left">
        <div class="actions"><div class="search" style="flex:1"><span>${icon('search')}</span><input class="input" id="q" placeholder="Search by name, code or color…${document.documentElement.classList.contains('touch') ? '' : '  (press / to focus)'}" value="${esc(this.q)}"></div></div>
        <div class="chips"><button class="chip ${!this.cat ? 'on' : ''}" data-cat="">All</button>${cats.map(c => `<button class="chip ${this.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
        <div class="prod-grid" id="grid"></div></div>
      <button class="btn primary cart-fab" id="cartFab"></button><div class="card cart"><div class="card-h"><button class="btn sm cart-back" id="cartBack">&larr;</button><h3>Current sale</h3><button class="btn ghost sm" id="clear">${icon('trash')} Clear cart</button></div>
        <div style="padding:12px 16px;border-bottom:1px solid var(--border)"><label class="field"><span>Customer</span><div style="display:flex;gap:6px"><select class="input" id="cust">${customers.map(c => `<option value="${c.id}" ${c.id === this.customer ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="btn sm" id="newCust" title="New customer">${icon('plus')}</button></div></label></div>
        <div style="padding:10px 16px 0"><button class="btn sm" id="custom" style="width:100%;justify-content:center">${icon('plus')} ${I18N.tr('Add service or item not in stock')}</button></div>
        <div class="cart-lines" id="lines"></div>
        <div class="cart-tot" id="tot"></div></div></div>`;
    const grid = el.querySelector('#grid');
    const drawGrid = () => {
      const q = '%' + this.q.trim().toLowerCase() + '%';
      const rows = DB.all(`SELECT p.* FROM products p WHERE active=1 ${this.cat ? 'AND category_id=?' : ''} AND (lower(name) LIKE ? OR lower(sku) LIKE ? OR lower(color) LIKE ? OR barcode=? OR name_ar LIKE ?) ORDER BY qty<=0, name LIMIT 120`, [...(this.cat ? [this.cat] : []), q, q, q, this.q.trim(), q]);
      grid.innerHTML = rows.map(p => `<div class="prod ${p.qty <= 0 ? 'out' : ''}" data-id="${p.id}">${p.image ? `<div class="p-img" style="background-image:url('${UI.imgSrc(p.image)}')"></div>` : ''}<div class="p-name">${esc(p.name)}</div><div class="small muted">${esc(p.sku)}${p.color ? ' · ' + esc(p.color) : ''}</div><div class="p-meta"><span class="p-price">${money(p.price)}</span><span>${p.qty <= 0 ? 'Out' : qty(p.qty) + ' left'}</span></div></div>`).join('') || '<div class="empty">No products match.</div>';
    };
    const drawCart = () => {
      const lines = el.querySelector('#lines');
      lines.innerHTML = this.cart.length ? this.cart.map((l, i) => `<div class="cart-line"><div><div style="font-weight:600;font-size:13px">${esc(l.name)}</div>${l.custom ? `<div class="small" style="color:var(--brand,#0B6FB8)">${I18N.tr('Service / not from stock')}</div>` : `<div class="small ${l.qty > l.stock ? '' : 'muted'}" style="${l.qty > l.stock ? 'color:var(--bad)' : ''}">${l.qty > l.stock ? '⚠ Only ' + qty(Math.max(l.stock, 0)) + ' in stock' : qty(l.stock) + ' in stock'}</div>`}</div><div class="num" style="font-weight:600">${money(l.qty * l.price)}</div>
        <div class="qty"><button class="qbtn" data-dec="${i}">−</button><input class="input" data-qty="${i}" value="${l.qty}"><button class="qbtn" data-inc="${i}">+</button><span class="small muted" style="margin:0 4px">×</span><input class="input price" data-price="${i}" value="${l.price}" ${S.can('costs') || l.custom ? '' : 'readonly'} title="Unit price"></div><div style="text-align:end"><button class="btn ghost sm" data-rm="${i}">${icon('x')}</button></div></div>`).join('')
        : `<div class="empty">Click a product to add it.<br><span class="small">Tip: search, then press <span class="kbd">Enter</span> to add the first match.</span></div>`;
      const sub = S.r2(this.cart.reduce((s, l) => s + l.qty * l.price, 0)); const taxable = S.r2(sub - (+this.discount || 0)); const vat = S.vatOn() ? S.r2(taxable * S.setting('tax_rate') / 100) : 0; const total = S.r2(taxable + vat);
      el.querySelector('#tot').innerHTML = `<div class="row"><span class="muted">Subtotal</span><span class="num">${money(sub)}</span></div>
        <div class="row" style="align-items:center"><span class="muted">Discount ($)</span><input class="input" id="disc" style="width:100px;text-align:end;padding:4px 8px" value="${this.discount || ''}" placeholder="0.00"></div>
        ${vat ? `<div class="row"><span class="muted">VAT ${UI.esc(S.setting('tax_rate'))}%</span><span class="num">${money(vat)}</span></div>` : ''}
        <div class="row" style="margin-top:6px"><span class="big">Total</span><span class="big num">${money(total)}</span></div>
        ${S.setting('show_lbp') === '1' ? `<div class="row small muted"><span></span><span>${UI.lbp(total)}</span></div>` : ''}
        <button class="btn primary lg" id="pay" style="width:100%;justify-content:center;margin-top:10px" ${this.cart.length ? '' : 'disabled'}>Charge ${money(total)}  <span class="kbd" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.5)">F9</span></button>
        <button class="btn" id="quote" style="width:100%;justify-content:center;margin-top:6px" ${this.cart.length ? '' : 'disabled'}>${this.fromQuote && DB.val("SELECT status FROM sales WHERE id=?", [this.fromQuote]) === 'quote' ? 'Save changes to ' + UI.esc(DB.val('SELECT number FROM sales WHERE id=?', [this.fromQuote])) : 'Save as quotation'}</button>`;
      el.querySelector('#disc').onchange = e => { this.discount = Math.max(0, +e.target.value || 0); drawCart(); };
      const fab = el.querySelector('#cartFab'), n = this.cart.reduce((s, l) => s + (+l.qty || 0), 0), sum = Math.max(0, this.cart.reduce((s, l) => s + l.qty * l.price, 0) - (this.discount || 0));
      fab.innerHTML = `${I18N.tr('View sale')} (${n}) · ${UI.money(sum)}`; fab.style.visibility = this.cart.length ? 'visible' : 'hidden';
      if (!this.cart.length) el.querySelector('.pos').classList.remove('cart-open');
      el.querySelector('#pay').onclick = () => this.checkout(drawCart, drawGrid);
      el.querySelector('#quote').onclick = () => this.saveQuote(drawCart);
    };
    const add = id => {
      const p = DB.one('SELECT * FROM products WHERE id=?', [id]);
      const ex = this.cart.find(l => l.product_id === id);
      if (ex) ex.qty = S.r2(ex.qty + 1); else this.cart.push({ product_id: id, name: p.name, qty: 1, price: p.price, stock: p.qty });
      if (p.qty <= 0) UI.toast(p.name + ' shows 0 in stock — check before selling.', 'err');
      drawCart();
    };
    grid.addEventListener('click', e => { const c = e.target.closest('.prod'); if (c) add(c.dataset.id); });
    el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { this.cat = b.dataset.cat; el.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x === b)); drawGrid(); });
    const qi = el.querySelector('#q');
    el.querySelector('#cartFab').onclick = () => el.querySelector('.pos').classList.add('cart-open');
    el.querySelector('#cartBack').onclick = () => el.querySelector('.pos').classList.remove('cart-open');
    qi.oninput = () => { this.q = qi.value; drawGrid(); };
    qi.onkeydown = e => { if (e.key === 'Enter') { const f = grid.querySelector('.prod'); if (f) { add(f.dataset.id); qi.select(); } } };
    el.querySelector('#lines').addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.inc) this.cart[t.dataset.inc].qty = S.r2(this.cart[t.dataset.inc].qty + 1);
      if (t.dataset.dec) { const l = this.cart[t.dataset.dec]; l.qty = S.r2(l.qty - 1); if (l.qty <= 0) this.cart.splice(t.dataset.dec, 1); }
      if (t.dataset.rm) this.cart.splice(t.dataset.rm, 1);
      drawCart();
    });
    el.querySelector('#lines').addEventListener('change', e => {
      const t = e.target; if (t.dataset.qty) { const v = +t.value; if (v > 0) this.cart[t.dataset.qty].qty = v; } if (t.dataset.price) { const v = +t.value; if (v >= 0) this.cart[t.dataset.price].price = v; } drawCart();
    });
    el.querySelector('#clear').onclick = () => { this.cart = []; this.discount = 0; this.fromQuote = null; drawCart(); };
    el.querySelector('#custom').onclick = () => this.customItem(drawCart);
    el.querySelector('#cust').onchange = e => this.customer = e.target.value;
    el.querySelector('#newCust').onclick = () => Pages.partners.edit({ type: 'customer' }, id => { this.customer = id; this.render(el); });
    if (this._key) document.removeEventListener('keydown', this._key);
    this._key = e => { if (!document.body.contains(qi)) return document.removeEventListener('keydown', self._key); if (e.key === 'F9' && self.cart.length) { e.preventDefault(); self.checkout(drawCart, drawGrid); } if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); qi.focus(); } };
    document.addEventListener('keydown', this._key);
    drawGrid(); drawCart(); if (!document.documentElement.classList.contains('touch')) qi.focus();
  },
  // A line that is not in Inventory (a service, delivery, installation, a special order…): no stock is taken or added back.
  customItem(drawCart) {
    const mgr = S.can('costs'); const T = I18N.tr;
    UI.modal({ title: T('Add service or item not in stock'), body: `<p class="small muted">${T('This line goes on the sale or quotation only. It is not added to Inventory and no stock is taken.')}</p>
      <label class="field"><span>${T('Description')}</span><input class="input" name="name" dir="auto" placeholder="${T('e.g. Installation, Delivery, Glass cut to size')}"></label>
      <div class="grid g2"><label class="field"><span>${T('Quantity')}</span><input class="input" name="qty" value="1" inputmode="decimal"></label>
      <label class="field"><span>${T('Unit price ($)')}</span><input class="input" name="price" inputmode="decimal" placeholder="0.00"></label></div>
      ${mgr ? `<label class="field"><span>${T('Your cost ($), optional')}</span><input class="input" name="cost" inputmode="decimal" placeholder="0.00"></label><p class="small muted">${T('Used for profit in Reports. Leave empty if it has no cost.')}</p>` : ''}<div class="err-msg"></div>`,
      onMount: ov => setTimeout(() => ov.querySelector('[name=name]').focus(), 50),
      actions: [{ label: T('Cancel'), onClick: () => { } }, { label: T('Add to sale'), cls: 'primary', onClick: ov => {
        const d = UI.formData(ov); const name = String(d.name || '').trim(); const q = +d.qty, p = +d.price, c = mgr ? +(d.cost || 0) : 0;
        if (!name) throw new Error(T('Type a description.'));
        if (!(q > 0)) throw new Error(T('Quantity must be more than 0.'));
        if (!(p >= 0) || d.price === '') throw new Error(T('Enter the unit price.'));
        if (!(c >= 0)) throw new Error(T('Cost must be zero or more.'));
        this.cart.push({ product_id: null, custom: true, name, qty: S.r2(q), price: S.r2(p), cost: S.r2(c), stock: null }); drawCart();
      } }] });
  },
  checkout(drawCart, drawGrid) {
    const { money, esc } = UI;
    const taxable = S.r2(this.cart.reduce((s, l) => s + l.qty * l.price, 0) - (+this.discount || 0)); const total = S.r2(taxable + (S.vatOn() ? S.r2(taxable * S.setting('tax_rate') / 100) : 0));
    const walk = this.customer === S.walkInId();
    UI.modal({ title: 'Payment', body: `<div class="tile" style="text-align:center;margin-bottom:14px"><div class="t-label">Amount due</div><div class="t-value" style="font-size:32px">${money(total)}</div>${S.setting('show_lbp') === '1' ? `<div class="t-sub">${UI.lbp(total)}</div>` : ''}</div>
      <div class="grid g2"><label class="field"><span>Payment method</span><select class="input" name="method"><option value="cash">Cash</option><option value="card">Card</option><option value="transfer">Bank transfer / Whish / OMT</option></select></label>
      <label class="field"><span>Amount received now ($)</span><input class="input" name="paid" value="${total}"></label></div>
      <p class="small muted">${walk ? 'Walk-in sales must be paid in full. Choose a named customer for credit sales.' : 'Enter less than the total to put the rest on the customer\'s account.'}</p>
      <label class="field"><span>Note (optional)</span><input class="input" name="notes" placeholder="e.g. delivery to site"></label><div class="err-msg"></div>`,
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Complete sale', cls: 'primary', onClick: ov => {
        const d = UI.formData(ov);
        const id = S.createSale({ customer_id: this.customer, items: this.cart.map(l => ({ product_id: l.product_id, name: l.name, cost: l.cost, qty: l.qty, price: l.price })), discount: this.discount, paid: +d.paid, payment_method: d.method, notes: d.notes }, { allowNegative: true });
        if (this.fromQuote) { DB.run("UPDATE sales SET status='converted', notes=TRIM(COALESCE(notes,'') || ' Converted to ' || (SELECT number FROM sales WHERE id=?)), updated_at=? WHERE id=? AND status='quote'", [id, new Date().toISOString(), this.fromQuote]); S.audit('quote.convert', id); }
        this.cart = []; this.discount = 0; this.fromQuote = null; drawCart(); drawGrid();
        Pages.sales.showReceipt(id, true);
      } }] });
  },
  saveQuote(drawCart) {
    const sub = S.r2(this.cart.reduce((s, l) => s + l.qty * l.price, 0));
    const taxable = S.r2(sub - (this.discount || 0)); const tax = S.vatOn() ? S.r2(taxable * S.setting('tax_rate') / 100) : 0;
    const open = this.fromQuote && DB.one("SELECT id, number FROM sales WHERE id=? AND status='quote'", [this.fromQuote]);
    if (open) {
      DB.tx(() => {
        DB.run('DELETE FROM sale_items WHERE sale_id=?', [open.id]);
        DB.run('UPDATE sales SET customer_id=?, subtotal=?, discount=?, tax=?, total=?, updated_at=? WHERE id=?', [this.customer, sub, this.discount || 0, tax, S.r2(taxable + tax), new Date().toISOString(), open.id]);
        this.cart.forEach(l => DB.insert('sale_items', { sale_id: open.id, product_id: l.product_id, name: l.name, qty: l.qty, price: l.price, cost: l.product_id ? 0 : (+l.cost || 0) }));
      });
      S.audit('quote.edit', open.number); UI.toast('Quotation updated', 'ok');
      this.cart = []; this.discount = 0; this.fromQuote = null; drawCart();
      Pages.sales.showReceipt(open.id, true); return;
    }
    const number = S.nextNumber('sales', 'QT-');
    let id;
    DB.tx(() => {
      id = DB.insert('sales', { number, date: S.today(), customer_id: this.customer, subtotal: sub, discount: this.discount || 0, tax, total: S.r2(taxable + tax), paid: 0, status: 'quote', user_id: S.user.id });
      this.cart.forEach(l => DB.insert('sale_items', { sale_id: id, product_id: l.product_id, name: l.name, qty: l.qty, price: l.price, cost: l.product_id ? 0 : (+l.cost || 0) }));
    });
    S.audit('quote.create', number);
    this.cart = []; this.discount = 0; this.fromQuote = null; drawCart();
    Pages.sales.showReceipt(id, true);
  }
};
