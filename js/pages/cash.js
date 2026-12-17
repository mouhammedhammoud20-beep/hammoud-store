Pages.cash = {
  st: { from: '', to: '', account: '', dir: '' },
  render(el, params) {
    const { esc, money, fdate, icon } = UI; const st = this.st;
    if (!st.from) { st.from = S.today().slice(0, 8) + '01'; st.to = S.today(); }
    const where = 'date BETWEEN ? AND ?' + (st.account ? ' AND account=?' : '') + (st.dir ? ' AND direction=?' : ''); const args = [st.from, st.to, ...(st.account ? [st.account] : []), ...(st.dir ? [st.dir] : [])];
    const rows = DB.all(`SELECT c.*, p.name partner, u.username FROM cash_entries c LEFT JOIN partners p ON p.id=c.partner_id LEFT JOIN users u ON u.id=c.user_id WHERE ${where} ORDER BY date DESC, created_at DESC`, args);
    const tin = rows.filter(r => r.direction === 'in').reduce((s, r) => s + r.amount, 0), tout = rows.filter(r => r.direction === 'out').reduce((s, r) => s + r.amount, 0);
    const opening = S.cashBalance(new Date(new Date(st.from).getTime() - 864e5).toISOString().slice(0, 10), st.account || null);
    const outCats = {}; rows.filter(r => r.direction === 'out').forEach(r => outCats[r.category] = (outCats[r.category] || 0) + r.amount);
    const inCats = {}; rows.filter(r => r.direction === 'in').forEach(r => inCats[r.category] = (inCats[r.category] || 0) + r.amount);
    el.innerHTML = `<div class="page-head"><div><h1>Cash Flow</h1><p>All money coming in and going out, across the cash drawer and the bank.</p></div>
      <div class="actions"><button class="btn" id="xls">${icon('download')} Export</button><button class="btn" id="tr">Transfer cash ↔ bank</button><button class="btn" id="in">+ Money in</button><button class="btn primary" id="out">− Expense / money out</button></div></div>
      <div class="tiles"><div class="tile"><div class="t-label">Cash drawer now</div><div class="t-value">${money(S.cashBalance(null, 'cash'))}</div></div><div class="tile"><div class="t-label">Bank now</div><div class="t-value">${money(S.cashBalance(null, 'bank'))}</div></div>
        <div class="tile"><div class="t-label">Money in (period)</div><div class="t-value delta-up">${money(tin)}</div></div><div class="tile"><div class="t-label">Money out (period)</div><div class="t-value delta-down">${money(tout)}</div></div>
        <div class="tile"><div class="t-label">Net cash flow</div><div class="t-value">${money(tin - tout)}</div><div class="t-sub">Opening ${money(opening)} → closing ${money(opening + tin - tout)}</div></div></div>
      <div class="cols mb"><div class="card"><div class="card-h"><h3>Money in vs out, last 6 months</h3></div><div class="card-b"><div class="chart" id="cf"></div></div></div>
        <div class="card"><div class="card-h"><h3>Where the money went (period)</h3></div><div class="card-b">${UI.hbars(Object.entries(outCats).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v })), money, '#f47230') || '<div class="empty">No outflows</div>'}
          <h3 style="margin:16px 0 6px">Where it came from</h3>${UI.hbars(Object.entries(inCats).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v })), money, '#257de0') || '<div class="muted">No inflows</div>'}</div></div></div>
      <div class="card"><div class="card-h"><h3>Cash book</h3><div class="actions"><select class="input" id="acc" style="width:130px"><option value="">All accounts</option><option value="cash" ${st.account === 'cash' ? 'selected' : ''}>Cash</option><option value="bank" ${st.account === 'bank' ? 'selected' : ''}>Bank</option></select>
        <select class="input" id="dir" style="width:120px"><option value="">In &amp; out</option><option value="in" ${st.dir === 'in' ? 'selected' : ''}>In only</option><option value="out" ${st.dir === 'out' ? 'selected' : ''}>Out only</option></select>
        <input type="date" class="input" id="from" value="${st.from}" style="width:150px"><span class="muted">to</span><input type="date" class="input" id="to" value="${st.to}" style="width:150px"></div></div>
      <div class="table-wrap" style="max-height:520px"><table class="t"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Account</th><th class="num">In</th><th class="num">Out</th><th>By</th></tr></thead><tbody>
      ${rows.map(r => `<tr data-ce="${r.id}" style="cursor:pointer"><td>${fdate(r.date)}</td><td>${UI.badge(r.category, r.direction === 'in' ? 'good' : S.EXPENSE_CATS.includes(r.category) ? 'bad' : 'neutral')}</td><td>${esc(r.partner ? r.partner + (r.note ? ' · ' : '') : '')}${esc(r.note || r.ref_number || '')}</td><td>${r.account === 'bank' ? 'Bank' : 'Cash'}</td><td class="num delta-up">${r.direction === 'in' ? money(r.amount) : ''}</td><td class="num delta-down">${r.direction === 'out' ? money(r.amount) : ''}</td><td class="muted">${esc(r.username || '')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No entries in this period.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="4">${rows.length} entries</td><td class="num">${money(tin)}</td><td class="num">${money(tout)}</td><td></td></tr></tfoot></table></div></div>`;
    const ms = S.monthly(6);
    UI.barChart(el.querySelector('#cf'), { labels: ms.map(m => m.label), hatchLast: true, series: [{ name: 'Money in', color: '#257de0', values: ms.map(m => m.cashIn) }, { name: 'Money out', color: '#f47230', values: ms.map(m => m.cashOut) }] });
    const re = () => this.render(el, {});
    el.querySelector('#acc').onchange = e => { st.account = e.target.value; re(); }; el.querySelector('#dir').onchange = e => { st.dir = e.target.value; re(); };
    el.querySelector('#from').onchange = e => { st.from = e.target.value; re(); }; el.querySelector('#to').onchange = e => { st.to = e.target.value; re(); };
    el.querySelector('#out').onclick = () => this.entry('out'); el.querySelector('#in').onclick = () => this.entry('in'); el.querySelector('#tr').onclick = () => this.transfer();
    el.querySelector('#xls').onclick = () => UI.exportExcel(`CashBook_${st.from}_to_${st.to}`, [{ name: 'Cash book', rows: [['Date', 'Category', 'Partner', 'Description', 'Account', 'In', 'Out'], ...rows.map(r => [r.date, r.category, r.partner || '', r.note || r.ref_number || '', r.account, r.direction === 'in' ? r.amount : '', r.direction === 'out' ? r.amount : ''])] }]);
    el.querySelectorAll('[data-ce]').forEach(tr => tr.onclick = () => this.editEntry(tr.dataset.ce));
    if (params.new) { history.replaceState(null, '', '#/cash'); this.entry(params.new); }
  },
  entry(dir) {
    const cats = dir === 'out' ? [...S.EXPENSE_CATS, ...(S.vatOn() ? ['VAT payment'] : []), ...(S.can('settings') ? ['Owner withdrawal'] : [])] : [...S.INCOME_CATS, ...(S.can('settings') ? ['Owner deposit'] : [])];
    UI.modal({ title: dir === 'out' ? 'Record expense / money out' : 'Record money in', body: `<div class="grid g2"><label class="field"><span>Category</span><select class="input" name="category">${cats.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label class="field"><span>Amount ($)</span><input class="input" name="amount"></label><label class="field"><span>Account</span><select class="input" name="account"><option value="cash">Cash drawer</option><option value="bank">Bank</option></select></label>
      <label class="field"><span>Date</span><input type="date" class="input" name="date" value="${S.today()}"></label><label class="field" style="grid-column:span 2"><span>Description</span><input class="input" name="note" placeholder="${dir === 'out' ? 'e.g. Generator bill for November' : ''}"></label></div><div class="err-msg"></div>`,
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Save', cls: 'primary', onClick: ov => { S.addCash({ ...UI.formData(ov), direction: dir }); UI.toast('Saved', 'ok'); App.route(); } }] });
  },
  // correct or remove a line typed by hand (managers)
  editEntry(id, after) {
    const { esc, money, fdate } = UI; const c = DB.one('SELECT c.*, p.name partner FROM cash_entries c LEFT JOIN partners p ON p.id=c.partner_id WHERE c.id=?', [id]); if (!c) return;
    const done = () => { if (after) after(); else App.route(); };
    if (!S.can('costs')) { UI.toast('Ask a manager to change payments.', 'bad'); return; }
    if (!S.cashEditable(c)) { UI.toast(c.category === 'Transfer' ? 'A transfer cannot be changed. Make a transfer the other way instead.' : `This line comes from ${c.ref_number || 'an invoice or purchase'}. Change it there.`, 'bad'); return; }
    UI.modal({ title: 'Correct ' + (c.category || 'entry').toLowerCase(), body: `<p class="muted">${esc(c.category)}${c.partner ? ' · <b>' + esc(c.partner) + '</b>' : ''} · ${fdate(c.date)} · ${money(c.amount)}</p>
      <div class="grid g2"><label class="field"><span>Amount ($)</span><input class="input" name="amount" value="${c.amount}" inputmode="decimal"></label>
      <label class="field"><span>Account</span><select class="input" name="account"><option value="cash" ${c.account !== 'bank' ? 'selected' : ''}>Cash</option><option value="bank" ${c.account === 'bank' ? 'selected' : ''}>Bank</option></select></label>
      <label class="field"><span>Date</span><input type="date" class="input" name="date" value="${esc(c.date)}"></label><label class="field"><span>Description</span><input class="input" name="note" value="${esc(c.note || '')}"></label></div>
      <p class="small muted">${c.partner ? 'The balance of ' + esc(c.partner) + ' and the' : 'The'} cash book update straight away. The change is written in the activity log.</p><div class="err-msg"></div>`,
      actions: [{ label: 'Delete', cls: 'danger', onClick: async (ov, close) => { close(); if (await UI.confirmBox('Delete this ' + (c.category || 'entry').toLowerCase() + '?', `${money(c.amount)} on ${fdate(c.date)}${c.partner ? ' · ' + esc(c.partner) : ''}. It is removed from the cash book${c.partner ? ' and from their balance' : ''}.`, 'Delete', true)) { S.deleteCash(c.id); UI.toast('Deleted', 'ok'); done(); } return false; } },
        { label: 'Cancel', onClick: () => { } }, { label: 'Save', cls: 'primary', onClick: ov => { S.updateCash(c.id, UI.formData(ov)); UI.toast('Saved', 'ok'); done(); } }] });
  },
  transfer() {
    UI.modal({ title: 'Transfer between cash and bank', body: `<div class="grid g2"><label class="field"><span>From</span><select class="input" name="from"><option value="cash">Cash drawer → Bank</option><option value="bank">Bank → Cash drawer</option></select></label><label class="field"><span>Amount ($)</span><input class="input" name="amount"></label></div><div class="err-msg"></div>`,
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Transfer', cls: 'primary', onClick: ov => { const d = UI.formData(ov); const to = d.from === 'cash' ? 'bank' : 'cash';
        DB.tx(() => { S.addCash({ direction: 'out', amount: d.amount, account: d.from, category: 'Transfer', note: 'Transfer to ' + to }); S.addCash({ direction: 'in', amount: d.amount, account: to, category: 'Transfer', note: 'Transfer from ' + d.from }); }); UI.toast('Transfer recorded', 'ok'); App.route(); } }] });
  }
};
