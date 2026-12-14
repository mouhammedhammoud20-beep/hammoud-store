Pages.purchases = {
  render(el, params) {
    const { esc, money, fdate, icon } = UI;
    const rows = DB.all('SELECT pu.*, p.name supplier, (SELECT COUNT(*) FROM purchase_items WHERE purchase_id=pu.id) lines FROM purchases pu LEFT JOIN partners p ON p.id=pu.supplier_id ORDER BY date DESC, number DESC LIMIT 500');
    const m = DB.one("SELECT COALESCE(SUM(total),0) t, COUNT(*) n FROM purchases WHERE status='posted' AND date>=?", [S.today().slice(0, 8) + '01']);
    el.innerHTML = `<div class="page-head"><div><h1>Purchases</h1><p>Receive goods from suppliers. Stock and average cost update automatically.</p></div>
      <div class="actions"><button class="btn" id="xls">${icon('download')} Export</button><button class="btn primary" id="new">${icon('plus')} Receive stock</button></div></div>
      <div class="tiles"><div class="tile"><div class="t-label">Purchased this month</div><div class="t-value">${money(m.t)}</div><div class="t-sub">${m.n} purchase orders</div></div><div class="tile"><div class="t-label">Owed to suppliers</div><div class="t-value">${money(S.payables())}</div><div class="t-sub"><a href="#/partners?type=supplier">Pay suppliers →</a></div></div></div>
      <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Number</th><th>Date</th><th>Supplier</th><th class="num">Lines</th><th class="num">Total</th><th class="num">Paid</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr class="click" data-id="${r.id}"><td><b>${esc(r.number)}</b></td><td>${fdate(r.date)}</td><td>${esc(r.supplier)}</td><td class="num">${r.lines}</td><td class="num">${money(r.total)}</td><td class="num">${money(r.paid)}</td><td>${r.status === 'cancelled' ? UI.badge('Cancelled', 'neutral') : r.total - r.paid > 0.005 ? UI.badge('On credit ' + money(r.total - r.paid), 'warn') : UI.badge('Paid', 'good')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No purchases yet.</td></tr>'}</tbody></table></div></div>`;
    el.querySelector('#new').onclick = () => this.create();
    el.querySelector('tbody').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) this.view(tr.dataset.id); });
    el.querySelector('#xls').onclick = () => UI.exportExcel('Purchases_' + S.today(), [{ name: 'Purchases', rows: [['Number', 'Date', 'Supplier', 'Total', 'Paid', 'Balance'], ...rows.map(r => [r.number, r.date, r.supplier, r.total, r.paid, S.r2(r.total - r.paid)])] }]);
    if (params.new) { history.replaceState(null, '', '#/purchases'); this.create(); }
  },
  view(id) {
    const { esc, money, qty, fdate } = UI;
    const p = DB.one('SELECT pu.*, s.name supplier FROM purchases pu LEFT JOIN partners s ON s.id=pu.supplier_id WHERE pu.id=?', [id]); const items = DB.all('SELECT * FROM purchase_items WHERE purchase_id=?', [id]);
    const html = UI.wrapDoc(`<div class="doc"><div class="head"><div>${UI.docLogo()}<div class="brand">${esc(S.setting('store_name'))}</div><div class="muted">${esc(S.setting('store_address'))}</div></div><div><div class="title">GOODS RECEIPT</div><div class="muted" style="text-align:end">${esc(p.number)}<br>${fdate(p.date)}</div></div></div>
      <div class="meta"><div class="box"><div class="muted" style="font-size:11px">SUPPLIER</div><b>${esc(p.supplier)}</b></div></div>
      <table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Amount</th></tr></thead><tbody>${items.map(i => `<tr><td>${esc(i.name)}</td><td class="num">${qty(i.qty)}</td><td class="num">${money(i.cost)}</td><td class="num">${money(i.qty * i.cost)}</td></tr>`).join('')}</tbody></table>
      <table class="tot"><tr class="g"><td>Total</td><td class="num">${money(p.total)}</td></tr><tr><td>Paid</td><td class="num">${money(p.paid)}</td></tr><tr><td>Balance</td><td class="num">${money(p.total - p.paid)}</td></tr></table></div>`, p.number);
    const actions = [{ label: 'Print', onClick: () => { UI.printHtml(html); return false; } }, { label: 'Save PDF', cls: 'primary', onClick: () => { UI.savePdf(p.number, html); return false; } }];
    if (p.status === 'posted' && S.can('purchases')) actions.unshift({ label: 'Edit', onClick: (ov, close) => { close(); this.create(id); return false; } });
    if (p.status === 'posted' && S.can('purchases')) actions.unshift({ label: 'Cancel purchase', cls: 'danger', onClick: async (ov, close) => { close(); if (await UI.confirmBox('Cancel this purchase?', 'The quantities will be taken back out of stock, the average cost goes back to what it was, and any amount paid is returned to the cash book. Then enter the purchase again with the right numbers. This cannot be undone.', 'Cancel purchase', true)) { try { S.cancelPurchase(id); UI.toast('Purchase cancelled', 'ok'); } catch (e) { UI.toast(e.message, 'err'); } App.route(); } return false; } });
    UI.modal({ title: p.number + ' · ' + p.supplier + (p.status === 'cancelled' ? ' · Cancelled' : ''), wide: true, body: `<iframe sandbox="" style="width:100%;height:55vh;border:1px solid var(--border);border-radius:8px"></iframe>`, onMount: ov => ov.querySelector('iframe').srcdoc = html,
      actions });
  },
  create(pid) {
    const { esc, money } = UI; const ed = pid ? DB.one('SELECT * FROM purchases WHERE id=?', [pid]) : null; const sups = DB.all("SELECT id,name FROM partners WHERE type='supplier' AND active=1 ORDER BY name");
    const prods = DB.all('SELECT id,name,sku,cost,qty FROM products WHERE active=1 ORDER BY name'); const lines = ed ? DB.all('SELECT product_id, name, qty, cost FROM purchase_items WHERE purchase_id=?', [pid]) : [];
    const edAcct = ed ? DB.val("SELECT account FROM cash_entries WHERE ref_id=? AND category='Purchase' LIMIT 1", [pid]) : null;
    if (ed && !sups.find(s => s.id === ed.supplier_id)) sups.push({ id: ed.supplier_id, name: DB.val('SELECT name FROM partners WHERE id=?', [ed.supplier_id]) || '?' });
    UI.modal({ title: ed ? 'Edit ' + ed.number : 'Receive stock from supplier', wide: true, body: `<div class="grid g3"><label class="field"><span>Supplier *</span><div style="display:flex;gap:6px"><select class="input" name="supplier">${sups.map(s => `<option value="${s.id}" ${ed && ed.supplier_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button class="btn sm" data-ns type="button">+</button></div></label>
        <label class="field"><span>Date</span><input type="date" class="input" name="date" value="${ed ? ed.date : S.today()}"></label><label class="field"><span>Supplier invoice # (optional)</span><input class="input" name="notes" value="${ed ? esc(ed.notes || '') : ''}"></label></div>
      <div style="display:flex;gap:8px;margin:16px 0 8px"><input class="input" list="plist" id="padd" placeholder="Type to find a product and press Enter…"><datalist id="plist">${prods.map(p => `<option value="${esc(p.sku)} · ${esc(p.name)}">`).join('')}</datalist></div>
      <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px;max-height:280px"><table class="t"><thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Amount</th><th></th></tr></thead><tbody id="pl"></tbody></table></div>
      <div class="grid g3" style="margin-top:14px;align-items:end"><div><div class="muted small">Total</div><div style="font-size:22px;font-weight:700" id="ptot">$0.00</div></div><label class="field"><span>Amount paid now ($)</span><input class="input" name="paid" placeholder="Full amount" value="${ed ? ed.paid : ''}"></label><label class="field"><span>Paid from</span><select class="input" name="account"><option value="cash">Cash drawer</option><option value="bank" ${edAcct === 'bank' ? 'selected' : ''}>Bank</option></select></label></div><div class="err-msg"></div>`,
      onMount: ov => {
        const draw = () => { ov.querySelector('#pl').innerHTML = lines.map((l, i) => `<tr><td>${esc(l.name)}</td><td class="num"><input class="input" style="width:80px;text-align:end" data-q="${i}" value="${l.qty}"></td><td class="num"><input class="input" style="width:90px;text-align:end" data-c="${i}" value="${l.cost}"></td><td class="num">${money(l.qty * l.cost)}</td><td><button class="btn ghost sm" data-r="${i}" type="button">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">No lines yet</td></tr>'; ov.querySelector('#ptot').textContent = money(lines.reduce((s, l) => s + l.qty * l.cost, 0)); };
        const inp = ov.querySelector('#padd');
        const addLine = () => { const sku = inp.value.split(' · ')[0]; const p = prods.find(x => x.sku === sku); if (!p) return; if (!lines.find(l => l.product_id === p.id)) lines.push({ product_id: p.id, name: p.name, qty: 1, cost: p.cost }); inp.value = ''; draw(); };
        inp.addEventListener('change', addLine); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addLine(); } });
        ov.querySelector('#pl').addEventListener('change', e => { const t = e.target; if (t.dataset.q) lines[t.dataset.q].qty = +t.value || 0; if (t.dataset.c) lines[t.dataset.c].cost = +t.value || 0; draw(); });
        ov.querySelector('#pl').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { lines.splice(b.dataset.r, 1); draw(); } });
        ov.querySelector('[data-ns]').onclick = () => Pages.partners.edit({ type: 'supplier' }, id => { const s = ov.querySelector('[name=supplier]'); s.insertAdjacentHTML('beforeend', `<option value="${id}" selected>${esc(DB.val('SELECT name FROM partners WHERE id=?', [id]))}</option>`); });
        draw();
      },
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: ed ? 'Save changes' : 'Confirm receipt', cls: 'primary', onClick: ov => {
        const d = UI.formData(ov); const items = lines.filter(l => l.qty > 0);
        if (ed) { S.editPurchase(pid, { date: d.date, supplier_id: d.supplier, items, paid: d.paid === '' ? undefined : +d.paid, notes: d.notes, account: d.account }); UI.toast('Purchase updated and inventory corrected', 'ok'); App.route(); return; }
        const id = S.createPurchase({ date: d.date, supplier_id: d.supplier, items, paid: d.paid === '' ? undefined : +d.paid, notes: d.notes });
        if (d.account === 'bank') DB.run("UPDATE cash_entries SET account='bank', updated_at=? WHERE ref_id=?", [new Date().toISOString(), id]);
        UI.toast('Stock received and inventory updated', 'ok'); App.route();
      } }] });
  }
};
