Pages.dashboard = {
  render(el) {
    const { money, esc, pct, qty } = UI; const t = S.today();
    const d = new Date(); const mFrom = t.slice(0, 8) + '01';
    const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1); const pFrom = prev.toISOString().slice(0, 8) + '01';
    const pTo = new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth(), 0).getDate())); const pToS = `${pTo.getFullYear()}-${String(pTo.getMonth() + 1).padStart(2, '0')}-${String(pTo.getDate()).padStart(2, '0')}`;
    const m = S.pnl(mFrom, t), pm = S.pnl(pFrom, pToS);
    const todayS = DB.one("SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE date=? AND status='posted'", [t]);
    const cash = S.cashBalance(null, 'cash'), bank = S.cashBalance(null, 'bank');
    const low = DB.all('SELECT p.*, c.name cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE active=1 AND qty<=min_stock ORDER BY qty ASC, name LIMIT 8');
    const lowCount = DB.val('SELECT COUNT(*) FROM products WHERE active=1 AND qty<=min_stock');
    const delta = (a, b) => b ? `<span class="${a >= b ? 'delta-up' : 'delta-down'}">${a >= b ? '▲' : '▼'} ${Math.abs((a - b) / b * 100).toFixed(0)}%</span> vs same days last month` : '';
    const showCost = S.can('costs');
    el.innerHTML = `
      <div class="page-head"><div><h1>Good ${d.getHours() < 12 ? 'morning' : d.getHours() < 18 ? 'afternoon' : 'evening'}, ${esc((S.user.full_name || '').split(' ')[0])}</h1><p>${d.toLocaleDateString(I18N.locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · here is how the store is doing.</p></div>
        <div class="actions"><a class="btn primary" href="#/pos">${UI.icon('plus')} New sale</a><a class="btn" href="#/purchases?new=1">Receive stock</a><a class="btn" href="#/cash?new=out">Record expense</a></div></div>
      <div class="tiles">
        <div class="tile"><div class="t-label">Sales today</div><div class="t-value">${money(todayS.v)}</div><div class="t-sub">${todayS.n} invoices</div></div>
        <div class="tile"><div class="t-label">Sales this month</div><div class="t-value">${money(m.netRevenue)}</div><div class="t-sub">${delta(m.netRevenue, pm.netRevenue)}</div></div>
        ${showCost ? `<div class="tile"><div class="t-label">Net profit this month</div><div class="t-value">${money(m.netProfit)}</div><div class="t-sub">Gross margin ${pct(m.grossMargin)} · after ${money(m.totalExpenses)} expenses</div></div>` : ''}
        <div class="tile"><div class="t-label">Cash on hand</div><div class="t-value">${money(cash)}</div><div class="t-sub">Bank ${money(bank)}</div></div>
        <div class="tile"><div class="t-label">Customers owe you</div><div class="t-value">${money(S.receivables())}</div><div class="t-sub"><a href="#/partners?type=customer">See who owes</a></div></div>
        ${showCost ? `<div class="tile"><div class="t-label">Stock value (cost)</div><div class="t-value">${money(S.inventoryValue())}</div><div class="t-sub">${lowCount ? `<a href="#/inventory?filter=low" style="color:var(--warn)">⚠ ${lowCount} items low or out</a>` : 'All items stocked'}</div></div>` : ''}
      </div>
      <div class="cols mb">
        <div class="card"><div class="card-h"><h3>Sales, last 30 days</h3><span class="small muted">Hover for daily totals</span></div><div class="card-b"><div class="chart" id="c30"></div></div></div>
        <div class="card"><div class="card-h"><h3>Top products this month</h3></div><div class="card-b" id="top"></div></div>
      </div>
      <div class="cols">
        ${showCost ? `<div class="card"><div class="card-h"><h3>Revenue, costs and profit by month</h3><a href="#/reports" class="small">Full reports →</a></div><div class="card-b"><div class="chart" id="cm"></div></div></div>` : '<div></div>'}
        <div class="card"><div class="card-h"><h3>Needs restocking</h3><a href="#/inventory?filter=low" class="small">View all ${lowCount} →</a></div>
          <div class="table-wrap"><table class="t"><tbody>${low.map(p => `<tr class="click" data-go="#/inventory?id=${p.id}"><td><div style="font-weight:600;font-size:13px">${esc(p.name)}</div><div class="small muted">${esc(p.cat || '')}</div></td><td class="num">${qty(p.qty)} ${esc(p.unit)}<div>${UI.stockBadge(p)}</div></td></tr>`).join('') || '<tr><td class="empty">Nothing to restock</td></tr>'}</tbody></table></div></div>
      </div>`;
    // 30-day line
    const days = [], vals = [];
    for (let i = 29; i >= 0; i--) { const dd = S.localDate(new Date(Date.now() - i * 864e5)); days.push(UI.fdate(dd).slice(0, 6)); vals.push(DB.val("SELECT COALESCE(SUM(total),0) FROM sales WHERE date=? AND status='posted'", [dd])); }
    UI.lineChart(el.querySelector('#c30'), { labels: days, series: [{ name: 'Sales', color: '#257de0', values: vals }] });
    const top = DB.all("SELECT si.name, SUM(si.qty*si.price) v FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.date>=? AND s.status='posted' GROUP BY COALESCE(si.product_id, 'x:' || si.name) ORDER BY v DESC LIMIT 7", [mFrom]);
    el.querySelector('#top').innerHTML = UI.hbars(top.map(r => ({ label: r.name, value: r.v }))) || '<div class="empty">No sales yet this month</div>';
    if (showCost) {
      const ms = S.monthly(6);
      UI.barChart(el.querySelector('#cm'), { labels: ms.map(x => x.label), hatchLast: true, series: [
        { name: 'Revenue', color: '#257de0', values: ms.map(x => x.netRevenue) },
        { name: 'Cost of goods + expenses', color: '#f47230', values: ms.map(x => x.cogs + x.totalExpenses) },
        { name: 'Net profit', color: '#00b894', values: ms.map(x => x.netProfit) }] });
    }
  }
};
