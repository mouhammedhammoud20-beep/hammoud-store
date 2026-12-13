Pages.forecast = {
  render(el) {
    const { money, esc, qty, pct } = UI; const f = S.forecast(); const c = f.current;
    const hist = f.history.slice(-6);
    const next3 = f.next.reduce((s, n) => s + n.net, 0);
    el.innerHTML = `<div class="page-head"><div><h1>Profit Forecast</h1><p>Expected earnings based on the last ${f.history.length} full months of sales and expenses. Estimates, not guarantees.</p></div></div>
      <div class="tiles"><div class="tile"><div class="t-label">This month, projected sales</div><div class="t-value">${money(c.projectedRevenue)}</div><div class="t-sub">${money(c.netRevenue)} so far, on pace for the full month</div></div>
        <div class="tile"><div class="t-label">This month, projected net profit</div><div class="t-value" style="color:${c.projectedNet >= 0 ? 'var(--good)' : 'var(--bad)'}">${money(c.projectedNet)}</div><div class="t-sub">Assumes about ${money(f.avgExpenses)} expenses (monthly average)</div></div>
        <div class="tile"><div class="t-label">Next 3 months, expected net profit</div><div class="t-value">${money(next3)}</div><div class="t-sub">Range ${money(f.next.reduce((s, n) => s + n.low, 0))} to ${money(f.next.reduce((s, n) => s + n.high, 0))}</div></div>
        <div class="tile"><div class="t-label">Profit waiting in stock</div><div class="t-value">${money(f.stockPotential)}</div><div class="t-sub">If current stock sells at list price (${money(f.stockRetail)} sales)</div></div></div>
      <div class="cols mb"><div class="card"><div class="card-h"><h3>Net profit: actual and expected</h3><span class="small muted">Solid = actual · hatched = forecast</span></div><div class="card-b"><div class="chart" id="fc"></div></div></div>
        <div class="card"><div class="card-h"><h3>Forecast detail</h3></div><table class="t"><thead><tr><th>Month</th><th class="num">Sales</th><th class="num">Gross profit</th><th class="num">Net profit</th></tr></thead><tbody>
        ${f.next.map(n => `<tr><td>${esc(n.label)}</td><td class="num">${money(n.revenue)}</td><td class="num">${money(n.gross)}</td><td class="num"><b>${money(n.net)}</b><div class="small muted">${money(n.low)} – ${money(n.high)}</div></td></tr>`).join('')}</tbody></table>
        <div class="card-b small muted">Method: straight-line trend of monthly sales and gross profit, minus average monthly expenses. Range allows sales to come in 6% above or below the trend.</div></div></div>
      <div class="card"><div class="card-h"><h3>Reorder suggestions</h3><span class="small muted">Items that will run out first at the current selling pace (last 60 days)</span></div><div class="table-wrap"><table class="t"><thead><tr><th>Product</th><th class="num">On hand</th><th class="num">Sells per week</th><th class="num">Runs out in</th><th class="num">Suggested order (45 days)</th><th class="num">Approx. cost</th></tr></thead><tbody>
        ${f.velocity.map(v => `<tr class="click" data-go="#/inventory?id=${v.id}"><td><b style="font-weight:600">${esc(v.name)}</b><div class="small muted">${esc(v.sku)}</div></td><td class="num">${qty(v.qty)}</td><td class="num">${qty(Math.round(v.perDay * 7 * 10) / 10)}</td><td class="num">${v.daysLeft <= 0 ? UI.badge('Out now', 'bad') : v.daysLeft < 14 ? UI.badge(Math.round(v.daysLeft) + ' days', 'warn') : Math.round(v.daysLeft) + ' days'}</td><td class="num">${qty(v.suggest)} ${esc(v.unit)}</td><td class="num">${money(v.suggest * v.cost)}</td></tr>`).join('')}</tbody></table></div></div>`;
    const labels = [...hist.map(h => h.label), c.label + ' (proj.)', ...f.next.map(n => n.label)];
    const actual = [...hist.map(h => h.netProfit), null, ...f.next.map(() => null)];
    const fore = [...hist.map(() => null), c.projectedNet, ...f.next.map(n => n.net)];
    this.chart(el.querySelector('#fc'), labels, actual, fore);
  },
  chart(el, labels, actual, fore) {
    // single bar per month: actual (solid) or forecast (hatched) of the same hue
    const vals = labels.map((_, i) => actual[i] ?? fore[i]);
    UI.barChart(el, { labels, series: [{ name: 'Net profit', color: '#00b894', values: vals }] });
    const svg = el.querySelector('svg'); const paths = svg.querySelectorAll('path[fill]');
    const def = `<pattern id="fh" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#00b894" opacity=".22"/><line x1="0" y1="0" x2="0" y2="6" stroke="#00b894" stroke-width="3"/></pattern>`;
    svg.querySelector('defs').insertAdjacentHTML('beforeend', def);
    let k = 0; paths.forEach(p => { if (p.getAttribute('fill') === '#00b894' || p.getAttribute('fill').startsWith('url')) { if (actual[k] === null) { p.setAttribute('fill', 'url(#fh)'); p.setAttribute('stroke', '#00b894'); } k++; } });
    el.querySelector('.legend').innerHTML = '<span><i style="background:#00b894"></i>Actual net profit</span><span><i style="background:repeating-linear-gradient(45deg,#00b894 0 2px,#c7efe6 2px 5px)"></i>Expected</span>';
  }
};
