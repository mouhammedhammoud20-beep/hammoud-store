Pages.partners = {
  type: 'customer', q: '',
  render(el, params) {
    const { esc, money, icon, fdate } = UI; if (params.type) this.type = params.type;
    if (this.type === 'supplier' && !S.can('purchases')) this.type = 'customer';
    const isC = this.type === 'customer';
    const rows = DB.all(`SELECT p.*, (SELECT MAX(date) FROM ${isC ? 'sales WHERE customer_id' : 'purchases WHERE supplier_id'}=p.id) last, (SELECT COALESCE(SUM(total),0) FROM ${isC ? "sales WHERE status='posted' AND customer_id" : "purchases WHERE status='posted' AND supplier_id"}=p.id) volume FROM partners p WHERE type=? AND active=1 ORDER BY name`, [this.type])
      .map(p => ({ ...p, balance: S.partnerBalance(p.id) }));
    el.innerHTML = `<div class="page-head"><div><h1>Customers &amp; Suppliers</h1><p>Contact details, account balances and statements.</p></div>
      <div class="actions"><button class="btn" id="xls">${icon('download')} Export</button><button class="btn primary" id="new">${icon('plus')} New ${isC ? 'customer' : 'supplier'}</button></div></div>
      <div class="card"><div class="card-h"><div class="actions"><div class="seg"><button data-t="customer" class="${isC ? 'on' : ''}">Customers</button>${S.can('purchases') ? `<button data-t="supplier" class="${!isC ? 'on' : ''}">Suppliers</button>` : ''}</div>
        <div class="search"><span>${icon('search')}</span><input class="input" id="q" placeholder="Search" value="${esc(this.q)}"></div></div><div class="muted">Total ${isC ? 'receivable' : 'payable'}: <b style="color:var(--text)">${money(rows.reduce((s, r) => s + Math.max(r.balance, 0), 0))}</b></div></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Phone</th><th>Area</th><th>Last ${isC ? 'purchase' : 'delivery'}</th><th class="num">Total ${isC ? 'bought' : 'supplied'}</th><th class="num">${isC ? 'Owes us' : 'We owe'}</th></tr></thead><tbody id="tb">
      ${rows.map(r => `<tr class="click" data-id="${r.id}" data-s="${esc((r.name + ' ' + r.phone).toLowerCase())}"><td><b style="font-weight:600">${esc(r.name)}</b></td><td>${esc(r.phone)}</td><td>${esc(r.address)}</td><td>${fdate(r.last)}</td><td class="num">${money(r.volume)}</td><td class="num">${r.balance > 0.005 ? `<span class="badge warn">${money(r.balance)}</span>` : r.balance < -0.005 ? `<span class="badge info" title="${isC ? 'We owe this customer' : 'Paid in advance to this supplier'}">${isC ? 'Credit' : 'Advance'} ${money(-r.balance)}</span>` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { this.type = b.dataset.t; history.replaceState(null, '', '#/partners'); this.render(el, {}); });
    const filt = () => el.querySelectorAll('#tb tr').forEach(tr => tr.style.display = tr.dataset.s.includes(this.q.toLowerCase()) ? '' : 'none');
    el.querySelector('#q').oninput = e => { this.q = e.target.value; filt(); }; filt();
    el.querySelector('#new').onclick = () => this.edit({ type: this.type }, () => App.route());
    el.querySelector('#tb').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) this.open(tr.dataset.id); });
    el.querySelector('#xls').onclick = () => UI.exportExcel((isC ? 'Customers_' : 'Suppliers_') + S.today(), [{ name: isC ? 'Customers' : 'Suppliers', rows: [['Name', 'Phone', 'Address', 'Total volume', 'Balance'], ...rows.map(r => [r.name, r.phone, r.address, S.r2(r.volume), r.balance])] }]);
  },
  edit(p, done) {
    const { esc } = UI;
    UI.modal({ title: p.id ? 'Edit ' + p.name : 'New ' + p.type, body: `<div class="grid g2"><label class="field" style="grid-column:span 2"><span>Name *</span><input class="input" name="name" value="${esc(p.name || '')}"></label>
      <label class="field"><span>Phone</span><input class="input" name="phone" value="${esc(p.phone || '')}"></label><label class="field"><span>Area / address</span><input class="input" name="address" value="${esc(p.address || '')}"></label>
      ${p.id ? '' : '<label class="field"><span>Opening balance ($)</span><input class="input" name="opening_balance" placeholder="0"></label>'}<label class="field" style="grid-column:span 2"><span>Notes</span><input class="input" name="notes" value="${esc(p.notes || '')}"></label></div><div class="err-msg"></div>`,
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Save', cls: 'primary', onClick: ov => { const d = UI.formData(ov); const id = S.savePartner({ ...p, ...d, opening_balance: d.opening_balance ?? p.opening_balance }); UI.toast('Saved', 'ok'); done && done(id); } }] });
  },
  statement(id) {
    const p = DB.one('SELECT * FROM partners WHERE id=?', [id]); const isC = p.type === 'customer'; const lines = [];
    if (p.opening_balance) lines.push({ date: '', ref: 'Opening balance', debit: p.opening_balance, credit: 0 });
    if (isC) { DB.all("SELECT * FROM sales WHERE customer_id=? AND status='posted'", [id]).forEach(s => { lines.push({ date: s.date, ref: s.number + ' · invoice', debit: s.total, credit: 0 }); if (s.paid) lines.push({ date: s.date, ref: s.number + ' · paid at sale', debit: 0, credit: s.paid }); }); }
    else { DB.all("SELECT * FROM purchases WHERE supplier_id=? AND status='posted'", [id]).forEach(s => { lines.push({ date: s.date, ref: s.number + ' · goods received', debit: s.total, credit: 0 }); if (s.paid) lines.push({ date: s.date, ref: s.number + ' · paid on delivery', debit: 0, credit: s.paid }); }); }
    DB.all("SELECT * FROM cash_entries WHERE partner_id=? AND category IN ('Customer payment','Supplier payment')", [id]).forEach(c => lines.push({ date: c.date, ref: 'Payment' + (c.note ? ' · ' + c.note : ''), debit: 0, credit: c.amount }));
    lines.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); let bal = 0; lines.forEach(l => { bal += l.debit - l.credit; l.bal = bal; });
    return { p, lines, isC };
  },
  open(id) {
    const { esc, money, fdate } = UI; const { p, lines, isC } = this.statement(id); const bal = S.partnerBalance(id);
    const html = UI.wrapDoc(`<div class="doc"><div class="head"><div>${UI.docLogo()}<div class="brand">${esc(S.setting('store_name'))}</div><div class="muted">${esc(S.setting('store_address'))} · ${esc(S.setting('store_phone'))}</div></div><div><div class="title">ACCOUNT STATEMENT</div><div class="muted" style="text-align:end">${fdate(S.today())}</div></div></div>
      <div class="meta"><div class="box"><b>${esc(p.name)}</b><br>${esc(p.phone)}<br>${esc(p.address)}</div><div class="box"><div class="muted" style="font-size:11px">BALANCE ${isC ? 'DUE' : 'OWED'}</div><div style="font-size:20px;font-weight:700">${money(bal)}</div></div></div>
      <table><thead><tr><th>Date</th><th>Description</th><th class="num">${isC ? 'Invoiced' : 'Received'}</th><th class="num">Paid</th><th class="num">Balance</th></tr></thead><tbody>${lines.map(l => `<tr><td>${fdate(l.date)}</td><td>${esc(l.ref)}</td><td class="num">${l.debit ? money(l.debit) : ''}</td><td class="num">${l.credit ? money(l.credit) : ''}</td><td class="num">${money(l.bal)}</td></tr>`).join('')}</tbody></table></div>`, 'Statement');
    UI.modal({ title: p.name, wide: true, body: `<div class="tiles"><div class="tile"><div class="t-label">${isC ? 'Owes us' : 'We owe'}</div><div class="t-value" style="color:${bal > 0 ? 'var(--warn)' : 'inherit'}">${money(bal)}</div></div><div class="tile"><div class="t-label">Phone</div><div style="margin-top:8px">${esc(p.phone || '—')}</div><div class="t-sub">${esc(p.address || '')}</div></div></div>
      <iframe sandbox="" style="width:100%;height:45vh;border:1px solid var(--border);border-radius:8px"></iframe>`, onMount: ov => ov.querySelector('iframe').srcdoc = html,
      actions: [...(S.can('costs') && p.name !== 'Walk-in Customer' ? [{ label: 'Delete', cls: 'danger', onClick: async (ov, close) => { close(); if (await UI.confirmBox('Delete ' + p.name + '?', 'They will be removed from the ' + (isC ? 'customer' : 'supplier') + ' list. Their past invoices and payments stay in your records and reports.', 'Delete', true)) { try { S.deletePartner(p.id); UI.toast('Deleted', 'ok'); } catch (e) { UI.toast(e.message, 'err'); } App.route(); } return false; } }] : []), { label: 'Edit details', onClick: (ov, close) => { close(); this.edit(p, () => App.route()); return false; } }, { label: 'Statement PDF', onClick: () => { UI.savePdf('Statement_' + p.name.replace(/\W+/g, '_'), html); return false; } },
        ...(S.can('costs') && DB.val("SELECT COUNT(*) FROM cash_entries WHERE partner_id=? AND category IN ('Customer payment','Supplier payment')", [id]) ? [{ label: 'Correct a payment', onClick: (ov, close) => { close(); this.payments(p); return false; } }] : []),
        ...(S.can('cash') || isC ? [{ label: isC ? 'Receive payment' : 'Pay supplier', cls: 'primary', onClick: (ov, close) => { close(); this.pay(p, bal); return false; } }] : [])] });
  },
  payments(p) {
    const { esc, money, fdate } = UI;
    const list = DB.all("SELECT * FROM cash_entries WHERE partner_id=? AND category IN ('Customer payment','Supplier payment') ORDER BY date DESC, created_at DESC", [p.id]);
    UI.modal({ title: 'Payments · ' + p.name, body: `<p class="muted">Tap the payment to correct or delete.</p><div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Note</th><th>Account</th><th class="num">Amount</th></tr></thead><tbody>
      ${list.map(c => `<tr data-pe="${c.id}" style="cursor:pointer"><td>${fdate(c.date)}</td><td>${esc(c.note || '')}</td><td>${c.account === 'bank' ? 'Bank' : 'Cash'}</td><td class="num"><b>${money(c.amount)}</b></td></tr>`).join('')}</tbody></table></div>`,
      onMount: (ov, close) => ov.querySelectorAll('[data-pe]').forEach(tr => tr.onclick = () => { close(); Pages.cash.editEntry(tr.dataset.pe, () => { App.route(); this.open(p.id); }); }),
      actions: [{ label: 'Close', onClick: () => { } }] });
  },
  pay(p, bal) {
    const isC = p.type === 'customer';
    UI.modal({ title: (isC ? 'Payment from ' : 'Payment to ') + p.name, body: `<p class="muted">Current balance: <b>${UI.money(bal)}</b></p><div class="grid g2"><label class="field"><span>Amount ($)</span><input class="input" name="amount" value="${Math.max(bal, 0)}"></label>
      <label class="field"><span>Account</span><select class="input" name="account"><option value="cash">Cash</option><option value="bank">Bank / transfer</option></select></label><label class="field"><span>Date</span><input type="date" class="input" name="date" value="${S.today()}"></label><label class="field"><span>Note</span><input class="input" name="note"></label></div><div class="err-msg"></div>`,
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Record payment', cls: 'primary', onClick: ov => { const d = UI.formData(ov); S.addCash({ ...d, direction: isC ? 'in' : 'out', category: isC ? 'Customer payment' : 'Supplier payment', partner_id: p.id }); UI.toast('Payment recorded', 'ok'); App.route(); } }] });
  }
};
