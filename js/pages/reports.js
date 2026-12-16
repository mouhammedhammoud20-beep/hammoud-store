Pages.reports = {
  st: { tab: 'pnl', preset: 'month', from: '', to: '' },
  range(preset) {
    const d = new Date(); const y = d.getFullYear(), m = d.getMonth(); const f = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    switch (preset) {
      case 'month': return [f(new Date(y, m, 1)), f(d)];
      case 'lastmonth': return [f(new Date(y, m - 1, 1)), f(new Date(y, m, 0))];
      case 'quarter': { const q = Math.floor(m / 3) * 3; return [f(new Date(y, q, 1)), f(d)]; }
      case '6m': return [f(new Date(y, m - 5, 1)), f(d)];
      case 'year': return [f(new Date(y, 0, 1)), f(d)];
    }
    return [this.st.from, this.st.to];
  },
  prevRange(from, to) {
    const months = { month: 1, lastmonth: 1, quarter: 3, '6m': 6, year: 12 }[this.st.preset];
    if (months) { const sh = d => { const x = new Date(d + 'T00:00:00'); const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() - months); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }; return [sh(from), this.st.preset === 'lastmonth' ? sh(to).slice(0, 8) + String(new Date(+sh(to).slice(0, 4), +sh(to).slice(5, 7), 0).getDate()).padStart(2, '0') : sh(to)]; } const a = new Date(from), b = new Date(to); const days = Math.round((b - a) / 864e5) + 1; const pb = new Date(a.getTime() - 864e5), pa = new Date(pb.getTime() - (days - 1) * 864e5); return [pa.toISOString().slice(0, 10), pb.toISOString().slice(0, 10)]; },
  render(el) {
    const { icon } = UI; const st = this.st;
    if (st.preset !== 'custom') [st.from, st.to] = this.range(st.preset);
    const tabs = [['pnl', 'Profit & Loss'], ['bs', 'Balance Sheet'], ['sales', 'Sales Analysis'], ['inv', 'Inventory Valuation'], ['aging', 'Who Owes What']];
    el.innerHTML = `<div class="page-head"><div><h1>Financial Reports</h1><p>Statements are built live from sales, purchases, stock and the cash book.</p></div>
      <div class="actions"><button class="btn" id="xls">${icon('download')} Excel</button><button class="btn" id="prt">${icon('print')} Print</button><button class="btn primary" id="pdf">${icon('pdf')} Save PDF</button></div></div>
      <div class="actions mb" style="justify-content:space-between"><div class="seg">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="actions" id="dates" ${['bs', 'inv', 'aging'].includes(st.tab) ? 'style="visibility:hidden"' : ''}><select class="input" id="preset" style="width:160px">${[['month', 'This month'], ['lastmonth', 'Last month'], ['quarter', 'This quarter'], ['6m', 'Last 6 months'], ['year', 'This year'], ['custom', 'Custom range']].map(([k, l]) => `<option value="${k}" ${st.preset === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input type="date" class="input" id="from" value="${st.from}" style="width:150px"><span class="muted">to</span><input type="date" class="input" id="to" value="${st.to}" style="width:150px"></div></div>
      <div id="rep"></div>`;
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; this.render(el); });
    el.querySelector('#preset').onchange = e => { st.preset = e.target.value; this.render(el); };
    el.querySelector('#from').onchange = e => { st.preset = 'custom'; st.from = e.target.value; this.render(el); };
    el.querySelector('#to').onchange = e => { st.preset = 'custom'; st.to = e.target.value; this.render(el); };
    const rep = this[st.tab](); el.querySelector('#rep').innerHTML = rep.html; if (rep.after) rep.after(el);
    const doc = () => UI.wrapDoc(`<div class="doc"><div class="head"><div>${UI.docLogo()}<div class="brand">${UI.esc(S.setting('store_name'))}</div><div class="muted">${UI.esc(S.setting('store_address'))}</div></div><div><div class="title">${UI.esc(rep.title.toUpperCase())}</div><div class="muted" style="text-align:end">${UI.esc(rep.period)}</div></div></div>${rep.print || rep.html}<div class="foot">Generated ${UI.fdatetime(new Date().toISOString())} by ${UI.esc(S.user.full_name)}</div></div>`, rep.title);
    el.querySelector('#pdf').onclick = () => UI.savePdf(rep.title.replace(/\W+/g, '_') + '_' + S.today(), doc());
    el.querySelector('#prt').onclick = () => UI.printHtml(doc());
    el.querySelector('#xls').onclick = () => UI.exportExcel(rep.title.replace(/\W+/g, '_') + '_' + S.today(), [{ name: rep.title, rows: [[S.setting('store_name')], [rep.title, rep.period], [], ...rep.rows] }]);
  },
  pnl() {
    const { money, pct, fdate } = UI; const st = this.st; const [pf, pt] = this.prevRange(st.from, st.to);
    const a = S.pnl(st.from, st.to), b = S.pnl(pf, pt);
    const ch = (x, y) => y ? `<span class="${x >= y ? 'delta-up' : 'delta-down'} small">${x >= y ? '▲' : '▼'} ${Math.abs((x - y) / Math.abs(y) * 100).toFixed(0)}%</span>` : '';
    const line = (cls, label, x, y, showCh = true) => `<tr class="${cls}"><td>${label}</td><td class="num">${money(x)}</td><td class="num muted">${money(y)}</td><td class="num">${showCh ? ch(x, y) : ''}</td></tr>`;
    const allCats = [...new Set([...a.expenses.map(e => e.category), ...b.expenses.map(e => e.category)])];
    const ev = (p, c) => (p.expenses.find(e => e.category === c) || {}).amount || 0;
    const html = `<div class="tiles"><div class="tile"><div class="t-label">Net sales</div><div class="t-value">${money(a.netRevenue)}</div><div class="t-sub">${a.invoices} invoices</div></div><div class="tile"><div class="t-label">Gross profit</div><div class="t-value">${money(a.grossProfit)}</div><div class="t-sub">Margin ${pct(a.grossMargin)}</div></div>
      <div class="tile"><div class="t-label">Operating expenses</div><div class="t-value">${money(a.totalExpenses)}</div></div><div class="tile"><div class="t-label">Net profit</div><div class="t-value" style="color:${a.netProfit >= 0 ? 'var(--good)' : 'var(--bad)'}">${money(a.netProfit)}</div><div class="t-sub">Net margin ${pct(a.netMargin)}</div></div></div>
      <div class="card"><table class="stmt"><tr class="h1"><td>Profit &amp; Loss</td><td class="num">${fdate(st.from)} – ${fdate(st.to)}</td><td class="num">Previous period</td><td class="num">Change</td></tr>
      <tr class="h1"><td>Income</td><td></td><td></td><td></td></tr>${line('l2', 'Gross sales', a.revenue, b.revenue)}${line('l2', 'Less: discounts given', -a.discounts, -b.discounts, false)}${line('h2 l2', 'Net sales', a.netRevenue, b.netRevenue)}
      ${line('l2', 'Less: cost of goods sold', -a.cogs, -b.cogs, false)}${line('total', 'Gross profit', a.grossProfit, b.grossProfit)}
      <tr class="h1"><td>Operating expenses</td><td></td><td></td><td></td></tr>${allCats.map(c => line('l2', c, ev(a, c), ev(b, c), false)).join('') || '<tr class="l2"><td class="muted">None recorded</td><td></td><td></td><td></td></tr>'}
      ${line('h2 l2', 'Total expenses', a.totalExpenses, b.totalExpenses)}${a.otherIncome || b.otherIncome ? line('l2', 'Other income', a.otherIncome, b.otherIncome, false) : ''}${a.stockAdjustments || b.stockAdjustments ? line('l2', 'Stock losses / adjustments', -a.stockAdjustments, -b.stockAdjustments, false) : ''}
      ${line('grand', 'NET PROFIT', a.netProfit, b.netProfit)}</table></div>`;
    const rows = [['Line', 'This period', 'Previous period'], ['Gross sales', a.revenue, b.revenue], ['Discounts', -a.discounts, -b.discounts], ['Net sales', a.netRevenue, b.netRevenue], ['Cost of goods sold', -a.cogs, -b.cogs], ['Gross profit', a.grossProfit, b.grossProfit], ...allCats.map(c => [c, -ev(a, c), -ev(b, c)]), ['Total expenses', -a.totalExpenses, -b.totalExpenses], ['Other income', a.otherIncome, b.otherIncome], ['Stock adjustments', -a.stockAdjustments, -b.stockAdjustments], ['Net profit', a.netProfit, b.netProfit]];
    return { title: 'Profit and Loss', period: `${fdate(st.from)} – ${fdate(st.to)}`, html, print: html.replace(/<div class="tiles">[\s\S]*?<\/div><\/div><div class="card">/, '<div>'), rows };
  },
  bs() {
    const { money, fdate } = UI; const b = S.balanceSheet(); const y = new Date().getFullYear();
    const r = (cls, l, v) => `<tr class="${cls}"><td>${l}</td><td class="num">${v === null ? '' : money(v)}</td></tr>`;
    const check = b.balanced;
    const html = `<div class="cols even"><div class="card"><table class="stmt"><tr class="h1"><td>Balance sheet</td><td class="num">As of ${fdate(S.today())}</td></tr>
      ${r('h1', 'Assets', b.assets)}${r('h2 l2', 'Current assets', b.assets)}${r('l3', 'Cash drawer', b.cash)}${r('l3', 'Bank accounts', b.bank)}${r('l3', 'Receivables (customers owe us)', b.receivables)}${b.supplierAdvances ? r('l3', 'Paid to suppliers in advance', b.supplierAdvances) : ''}${r('l3', 'Inventory (stock at average cost)', b.inventory)}${r('l2', 'Fixed assets', 0)}
      ${r('h1', 'Liabilities', b.liabilities)}${r('h2 l2', 'Current liabilities', b.liabilities)}${r('l3', 'Payables (we owe suppliers)', b.payables)}${b.customerCredits ? r('l3', 'Customer credit (we owe customers)', b.customerCredits) : ''}${b.vat ? r('l3', 'VAT payable', b.vat) : ''}
      ${r('h1', 'Equity', b.equity)}${r('l2', 'Owner capital (deposits, opening stock and opening balances, net of withdrawals)', b.capital)}${r('l2', `Current year earnings (${y})`, b.currentYear)}${r('l2', 'Previous years earnings', b.previousYears)}
      ${r('grand', 'Liabilities + Equity', b.liabilities + b.equity)}${b.difference ? r('', 'Unexplained difference (assets − liabilities − equity)', b.difference) : ''}</table></div>
      <div><div class="card mb"><div class="card-h"><h3>What this means</h3>${check ? UI.badge('Balanced', 'good') : UI.badge('Check data', 'bad')}</div><div class="card-b" style="line-height:1.6">
        ${check ? '' : `<div style="color:var(--bad);margin-bottom:10px">The records do not add up by <b>${money(b.difference)}</b>. Usual causes: product costs edited by hand, stock that went below zero, or data changed outside the app. Check recent stock adjustments and cost edits.</div>`}The store owns <b>${money(b.assets)}</b> in cash, stock and money owed by customers, and owes suppliers <b>${money(b.liabilities)}</b>.<br>
        The owner's stake in the business is <b>${money(b.equity)}</b>, of which <b>${money(b.currentYear)}</b> was earned this year.<br><br>
        <span class="muted small">Stock is <b>${(b.inventory / Math.max(b.assets, 1) * 100).toFixed(0)}%</b> of assets. Liquidity ratio (current assets ÷ current liabilities): <b>${b.liabilities ? (b.assets / b.liabilities).toFixed(1) + '×' : 'no debts'}</b>.</span></div></div>
        <div class="card"><div class="card-h"><h3>Asset mix</h3></div><div class="card-b">${UI.hbars([{ label: 'Inventory', value: b.inventory }, { label: 'Cash drawer', value: b.cash }, { label: 'Bank', value: b.bank }, { label: 'Receivables', value: b.receivables }].sort((x, z) => z.value - x.value))}</div></div></div></div>`;
    const rows = [['Line', 'Balance'], ['ASSETS', b.assets], ['Cash drawer', b.cash], ['Bank', b.bank], ['Receivables', b.receivables], ['Paid to suppliers in advance', b.supplierAdvances], ['Inventory', b.inventory], ['LIABILITIES', b.liabilities], ['Payables', b.payables], ['Customer credit', b.customerCredits], ['VAT payable', b.vat], ['EQUITY', b.equity], ['Owner capital', b.capital], ['Current year earnings', b.currentYear], ['Previous years earnings', b.previousYears], ['LIABILITIES + EQUITY', b.liabilities + b.equity], ['Unexplained difference', b.difference]];
    return { title: 'Balance Sheet', period: 'As of ' + fdate(S.today()), html, print: html.replace(/<\/table><\/div>[\s\S]*$/, '</table></div></div>'), rows };
  },
  sales() {
    const { money, esc, pct, qty, fdate } = UI; const st = this.st; const cost = S.can('costs');
    const byCat = DB.all(`SELECT CASE WHEN si.product_id IS NULL THEN 'Services & other' ELSE COALESCE(c.name,'Uncategorized') END name, SUM(si.qty*si.price) rev, SUM(si.qty*si.cost) cogs FROM sale_items si JOIN sales s ON s.id=si.sale_id LEFT JOIN products p ON p.id=si.product_id LEFT JOIN categories c ON c.id=p.category_id WHERE s.status='posted' AND s.date BETWEEN ? AND ? GROUP BY si.product_id IS NULL, c.id ORDER BY rev DESC`, [st.from, st.to]);
    const byProd = DB.all(`SELECT si.name, SUM(si.qty) q, SUM(si.qty*si.price) rev, SUM(si.qty*si.cost) cogs FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.status='posted' AND s.date BETWEEN ? AND ? GROUP BY si.product_id ORDER BY rev DESC LIMIT 25`, [st.from, st.to]);
    const byCust = DB.all(`SELECT p.name, COUNT(*) n, SUM(s.total) rev FROM sales s JOIN partners p ON p.id=s.customer_id WHERE s.status='posted' AND s.date BETWEEN ? AND ? GROUP BY p.id ORDER BY rev DESC LIMIT 10`, [st.from, st.to]);
    const byDow = DB.all(`SELECT strftime('%w', date) d, SUM(total) rev, COUNT(*) n FROM sales WHERE status='posted' AND date BETWEEN ? AND ? GROUP BY d`, [st.from, st.to]);
    const dn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const tbl = `<table class="t"><thead><tr><th>Product</th><th class="num">Qty sold</th><th class="num">Revenue</th>${cost ? '<th class="num">Gross profit</th><th class="num">Margin</th>' : ''}</tr></thead><tbody>${byProd.map(p => `<tr><td>${esc(p.name)}</td><td class="num">${qty(p.q)}</td><td class="num">${money(p.rev)}</td>${cost ? `<td class="num">${money(p.rev - p.cogs)}</td><td class="num">${pct((p.rev - p.cogs) / p.rev)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
    const html = `<div class="cols even mb"><div class="card"><div class="card-h"><h3>Sales by category</h3></div><div class="card-b">${UI.hbars(byCat.map(c => ({ label: c.name, value: c.rev })))}</div></div>
      <div class="card"><div class="card-h"><h3>Best customers</h3><span class="small muted">Walk-in included</span></div><div class="card-b">${UI.hbars(byCust.map(c => ({ label: c.name + ' (' + c.n + ')', value: c.rev })), money, '#00b894')}</div></div></div>
      <div class="cols mb"><div class="card"><div class="card-h"><h3>Top 25 products</h3></div><div class="table-wrap">${tbl}</div></div>
      <div class="card"><div class="card-h"><h3>Busiest days</h3></div><div class="card-b">${UI.hbars([1, 2, 3, 4, 5, 6, 0].map(i => { const r = byDow.find(x => +x.d === i); return { label: dn[i], value: r ? r.rev : 0 }; }), money, '#6a4ce2')}</div></div></div>`;
    const rows = [['Category', 'Revenue', ...(cost ? ['Gross profit'] : [])], ...byCat.map(c => [c.name, S.r2(c.rev), ...(cost ? [S.r2(c.rev - c.cogs)] : [])]), [], ['Product', 'Qty', 'Revenue', ...(cost ? ['Gross profit'] : [])], ...byProd.map(p => [p.name, p.q, S.r2(p.rev), ...(cost ? [S.r2(p.rev - p.cogs)] : [])])];
    return { title: 'Sales Analysis', period: `${fdate(st.from)} – ${fdate(st.to)}`, html, print: tbl, rows };
  },
  inv() {
    const { money, esc, pct } = UI;
    const cats = DB.all(`SELECT COALESCE(c.name,'Uncategorized') name, COUNT(*) n, SUM(CASE WHEN p.qty>0 THEN p.qty*p.cost ELSE 0 END) v, SUM(CASE WHEN p.qty>0 THEN p.qty*p.price ELSE 0 END) r FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.active=1 GROUP BY c.id ORDER BY v DESC`);
    const since = S.localDate(new Date(Date.now() - 90 * 864e5));
    const dead = DB.all(`SELECT p.name, p.qty, p.qty*p.cost v FROM products p WHERE p.active=1 AND p.qty>0 AND p.id NOT IN (SELECT si.product_id FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.date>=? AND si.product_id IS NOT NULL) ORDER BY v DESC LIMIT 15`, [since]);
    const tv = cats.reduce((s, c) => s + c.v, 0), tr = cats.reduce((s, c) => s + c.r, 0);
    const tbl = `<table class="t"><thead><tr><th>Category</th><th class="num">Products</th><th class="num">Value at cost</th><th class="num">Value at price</th><th class="num">Potential margin</th><th class="num">Share</th></tr></thead><tbody>${cats.map(c => `<tr><td>${esc(c.name)}</td><td class="num">${c.n}</td><td class="num">${money(c.v)}</td><td class="num">${money(c.r)}</td><td class="num">${c.r ? pct((c.r - c.v) / c.r) : '—'}</td><td class="num">${pct(c.v / tv)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="num">${cats.reduce((s, c) => s + c.n, 0)}</td><td class="num">${money(tv)}</td><td class="num">${money(tr)}</td><td class="num">${pct((tr - tv) / tr)}</td><td></td></tr></tfoot></table>`;
    const html = `<div class="cols mb"><div class="card"><div class="card-h"><h3>Stock value by category</h3></div><div class="table-wrap">${tbl}</div></div>
      <div class="card"><div class="card-h"><h3>Slow movers</h3><span class="small muted">No sales in 90 days</span></div><div class="table-wrap"><table class="t"><tbody>${dead.map(d => `<tr><td>${esc(d.name)}</td><td class="num">${money(d.v)}</td></tr>`).join('') || '<tr><td class="empty">Everything is moving</td></tr>'}</tbody></table></div><div class="card-b small muted">Cash tied up in slow stock: <b>${money(dead.reduce((s, d) => s + d.v, 0))}</b>. Consider a promotion or returning to supplier.</div></div></div>`;
    return { title: 'Inventory Valuation', period: 'As of ' + UI.fdate(S.today()), html, print: tbl, rows: [['Category', 'Products', 'Value at cost', 'Value at price'], ...cats.map(c => [c.name, c.n, S.r2(c.v), S.r2(c.r)]), ['Total', '', S.r2(tv), S.r2(tr)]] };
  },
  aging() {
    const { money, esc, fdate } = UI; const today = new Date(S.today());
    const custs = DB.all("SELECT * FROM partners WHERE type='customer' AND active=1").map(p => {
      let bal = S.partnerBalance(p.id); const b = { d0: 0, d30: 0, d60: 0, d90: 0 }; if (bal <= 0.005) return null; const total = bal;
      // allocate outstanding balance to newest invoices first (FIFO payments)
      for (const s of DB.all("SELECT date, total FROM sales WHERE customer_id=? AND status='posted' ORDER BY date DESC", [p.id])) { if (bal <= 0) break; const amt = Math.min(bal, s.total); const age = (today - new Date(s.date)) / 864e5; b[age <= 30 ? 'd0' : age <= 60 ? 'd30' : age <= 90 ? 'd60' : 'd90'] += amt; bal -= amt; }
      b.d90 += Math.max(bal, 0); return { name: p.name, phone: p.phone, total, ...b };
    }).filter(Boolean).sort((a, b) => b.total - a.total);
    const sum = k => custs.reduce((s, c) => s + c[k], 0);
    const tbl = `<table class="t"><thead><tr><th>Customer</th><th>Phone</th><th class="num">0–30 days</th><th class="num">31–60</th><th class="num">61–90</th><th class="num">90+</th><th class="num">Total due</th></tr></thead><tbody>${custs.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td class="num">${money(c.d0)}</td><td class="num">${money(c.d30)}</td><td class="num">${c.d60 ? `<span style="color:var(--warn)">${money(c.d60)}</span>` : money(0)}</td><td class="num">${c.d90 ? `<span style="color:var(--bad)">${money(c.d90)}</span>` : money(0)}</td><td class="num"><b>${money(c.total)}</b></td></tr>`).join('') || '<tr><td colspan="7" class="empty">No customer owes money</td></tr>'}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="num">${money(sum('d0'))}</td><td class="num">${money(sum('d30'))}</td><td class="num">${money(sum('d60'))}</td><td class="num">${money(sum('d90'))}</td><td class="num">${money(sum('total'))}</td></tr></tfoot></table>`;
    return { title: 'Receivables Aging', period: 'As of ' + fdate(S.today()), html: `<div class="card"><div class="card-h"><h3>Customer balances by age</h3><span class="small muted">Older debts are harder to collect, follow up on 60+ days first</span></div><div class="table-wrap">${tbl}</div></div>`, print: tbl,
      rows: [['Customer', 'Phone', '0-30', '31-60', '61-90', '90+', 'Total'], ...custs.map(c => [c.name, c.phone, S.r2(c.d0), S.r2(c.d30), S.r2(c.d60), S.r2(c.d90), S.r2(c.total)])] };
  }
};
