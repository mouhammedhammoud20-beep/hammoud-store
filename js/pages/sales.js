Pages.sales = {
  state: { tab: 'posted', q: '', from: '', to: '' },
  render(el, params) {
    const { esc, money, fdate, icon } = UI; const st = this.state;
    if (!st.from) { const d = new Date(Date.now() - 30 * 864e5); st.from = S.localDate(d); st.to = S.today(); }
    if (params.tab) st.tab = params.tab;
    const rows = () => DB.all(`SELECT s.*, p.name customer FROM sales s LEFT JOIN partners p ON p.id=s.customer_id WHERE s.status IN (?,?) AND s.date BETWEEN ? AND ? AND (s.number LIKE ? OR p.name LIKE ?) ORDER BY s.date DESC, s.number DESC LIMIT 1000`, [st.tab, st.tab === 'cancelled' ? 'quote_cancelled' : st.tab, st.from, st.to, '%' + st.q + '%', '%' + st.q + '%']);
    el.innerHTML = `<div class="page-head"><div><h1>Invoices &amp; Quotes</h1><p>Every sale, receipt and quotation. Click a row to view, print or export it.</p></div>
      <div class="actions"><a class="btn primary" href="#/pos">${icon('plus')} New sale</a><button class="btn" id="xls">${icon('download')} Export to Excel</button></div></div>
      <div class="card"><div class="card-h"><div class="actions"><div class="seg">${[['posted', 'Invoices'], ['quote', 'Quotations'], ['cancelled', 'Cancelled']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="search"><span>${icon('search')}</span><input class="input" id="q" placeholder="Search number or customer" value="${esc(st.q)}"></div></div>
        <div class="actions"><input type="date" class="input" id="from" value="${st.from}" style="width:150px"><span class="muted">to</span><input type="date" class="input" id="to" value="${st.to}" style="width:150px"></div></div>
        <div class="table-wrap" id="tbl"></div></div>`;
    const draw = () => {
      const r = rows(); const tot = r.reduce((a, s) => ({ t: a.t + s.total, p: a.p + s.paid }), { t: 0, p: 0 });
      el.querySelector('#tbl').innerHTML = r.length ? `<table class="t"><thead><tr><th>Number</th><th>Date</th><th>Customer</th><th>Payment</th><th class="num">Total</th><th class="num">Paid</th><th>Status</th></tr></thead><tbody>
        ${r.map(s => { const due = S.r2(s.total - s.paid); return `<tr class="click" data-id="${s.id}"><td><b>${esc(s.number)}</b></td><td>${fdate(s.date)}</td><td>${esc(s.customer)}</td><td>${esc(s.payment_method || '—')}</td><td class="num">${money(s.total)}</td><td class="num">${money(s.paid)}</td>
        <td>${s.status === 'quote' ? UI.badge('Quotation', 'info') : s.status === 'cancelled' ? UI.badge('Cancelled', 'neutral') : s.status === 'quote_cancelled' ? UI.badge('Cancelled quotation', 'neutral') : due > 0 ? UI.badge('Due ' + money(due), 'warn') : UI.badge('Paid', 'good')}</td></tr>`; }).join('')}</tbody>
        <tfoot><tr><td colspan="4">${r.length} documents</td><td class="num">${money(tot.t)}</td><td class="num">${money(tot.p)}</td><td></td></tr></tfoot></table>` : '<div class="empty">No documents in this period.</div>';
    };
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; this.render(el, {}); });
    el.querySelector('#q').oninput = e => { st.q = e.target.value; draw(); };
    el.querySelector('#from').onchange = e => { st.from = e.target.value; draw(); };
    el.querySelector('#to').onchange = e => { st.to = e.target.value; draw(); };
    el.querySelector('#tbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) this.showReceipt(tr.dataset.id); });
    el.querySelector('#xls').onclick = () => {
      const r = rows(); const items = DB.all(`SELECT s.number, s.date, si.name, si.qty, si.price, si.qty*si.price amount FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.status=? AND s.date BETWEEN ? AND ? ORDER BY s.date`, [st.tab, st.from, st.to]);
      UI.exportExcel(`Sales_${st.from}_to_${st.to}`, [{ name: 'Invoices', rows: [['Number', 'Date', 'Customer', 'Payment', 'Subtotal', 'Discount', 'Total', 'Paid', 'Balance due'], ...r.map(s => [s.number, s.date, s.customer, s.payment_method, s.subtotal, s.discount, s.total, s.paid, S.r2(s.total - s.paid)])] },
        { name: 'Lines', rows: [['Invoice', 'Date', 'Product', 'Qty', 'Unit price', 'Amount'], ...items.map(i => [i.number, i.date, i.name, i.qty, i.price, S.r2(i.amount)])] }]);
    };
    draw();
  },
  returnForm(s) {
    const { esc, money, qty } = UI; const walkIn = s.customer === 'Walk-in Customer';
    UI.modal({ title: 'Return items · ' + s.number, wide: true, body: `<p class="muted">Type how many of each item the customer brought back. The items go back into stock and the invoice is reduced.</p>
      <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px"><table class="t"><thead><tr><th>Item</th><th class="num">Sold</th><th class="num">Unit price</th><th class="num">Returned</th></tr></thead><tbody>
      ${s.items.map(i => `<tr><td>${esc(i.name)}</td><td class="num">${qty(i.qty)}</td><td class="num">${money(i.price)}</td><td class="num"><input class="input" style="width:80px;text-align:end" inputmode="decimal" data-ri="${i.id}" value="0"></td></tr>`).join('')}</tbody></table></div>
      <div id="rsum" style="margin-top:14px"></div>
      <div id="rmoney" style="display:none;margin-top:10px"><div class="grid g2"><label class="field"><span>The extra money the customer paid</span><select class="input" name="mode"><option value="refund">Give it back now</option>${walkIn ? '' : '<option value="credit">Keep it as credit on their account</option>'}</select></label>
      <label class="field"><span>Give back from</span><select class="input" name="account"><option value="cash">Cash drawer</option><option value="bank">Bank / card</option></select></label></div></div><div class="err-msg"></div>`,
      onMount: ov => {
        const lines = () => [...ov.querySelectorAll('[data-ri]')].map(x => ({ item_id: x.dataset.ri, qty: +x.value || 0 }));
        const upd = () => { const box = ov.querySelector('#rsum'); const mb = ov.querySelector('#rmoney');
          try { const pv = S.returnPreview(s.id, lines());
            box.innerHTML = `<div class="tiles"><div class="tile"><div class="t-label">Value returned</div><div class="t-value">${money(pv.value)}</div></div><div class="tile"><div class="t-label">New invoice total</div><div class="t-value">${money(pv.total)}</div></div>${pv.excess > 0.005 ? `<div class="tile"><div class="t-label">Customer paid extra</div><div class="t-value">${money(pv.excess)}</div></div>` : `<div class="tile"><div class="t-label">Still owed on invoice</div><div class="t-value">${money(Math.max(pv.total - s.paid, 0))}</div></div>`}</div>${pv.all ? '<p class="muted small">Everything was returned. If the money is given back, the invoice will be marked Cancelled.</p>' : ''}`;
            mb.style.display = pv.excess > 0.005 ? '' : 'none'; ov.querySelector('[name=account]').closest('.field').style.display = ov.querySelector('[name=mode]').value === 'refund' ? '' : 'none';
          } catch (e) { box.innerHTML = `<p class="muted small">${esc(e.message)}</p>`; mb.style.display = 'none'; } };
        ov.addEventListener('input', upd); ov.addEventListener('change', upd); upd();
        ov._lines = lines;
      },
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Confirm return', cls: 'primary', onClick: ov => {
        const d = UI.formData(ov); const r = S.returnItems(s.id, ov._lines(), { refund: d.mode !== 'credit', account: d.account });
        UI.toast(r.refunded ? 'Return saved · give back ' + money(r.refunded) : r.credit ? 'Return saved · ' + money(r.credit) + ' credit on account' : 'Return saved · items back in stock', 'ok');
        App.route(); setTimeout(() => this.showReceipt(s.id), 300);
      } }] });
  },
  showReceipt(id, fresh) {
    const s = S.saleDetail(id); const { icon } = UI; let format = 'a4';
    const doc = () => UI.receiptHtml(s, format);
    const actions = [];
    if (s.status === 'posted' && S.can('costs')) actions.push({ label: 'Cancel invoice', cls: 'danger', onClick: async (ov, close) => { close(); if (await UI.confirmBox('Cancel ' + s.number + '?', 'Stock will be returned and any payment refunded in the cash book. This cannot be undone.', 'Cancel invoice', true)) { S.cancelSale(id); UI.toast('Invoice cancelled', 'ok'); App.route(); } return false; } });
    if (s.status === 'posted' && S.can('costs')) actions.push({ label: 'Return items', onClick: (ov, close) => { close(); this.returnForm(s); return false; } });
    if (s.status === 'quote') actions.push({ label: 'Cancel quotation', cls: 'danger', onClick: async (ov, close) => { close(); if (await UI.confirmBox('Cancel ' + s.number + '?', 'The quotation moves to the Cancelled tab and can no longer be turned into an invoice. Stock and money are not affected.', 'Cancel quotation', true)) { try { S.cancelQuote(id); UI.toast('Quotation cancelled', 'ok'); } catch (e) { UI.toast(e.message, 'err'); } App.route(); } return false; } });
    if (s.status === 'quote') actions.push({ label: 'Edit quotation', cls: 'primary', onClick: (ov, close) => { close(); Pages.pos.cart = s.items.map(i => ({ product_id: i.product_id || null, custom: !i.product_id, name: i.name, qty: i.qty, price: i.price, cost: i.product_id ? undefined : i.cost, stock: i.product_id ? DB.val('SELECT qty FROM products WHERE id=?', [i.product_id]) : null })); Pages.pos.customer = s.customer_id; Pages.pos.discount = s.discount; Pages.pos.fromQuote = id; App.go('#/pos'); return false; } });
    actions.push({ label: `${icon('wa')} WhatsApp`, cls: 'wa', onClick: () => { WA.send(s, doc()); return false; } });
    actions.push({ label: `${icon('print')} Print`, onClick: () => { UI.printHtml(doc()); return false; } });
    actions.push({ label: `${icon('pdf')} Save PDF`, cls: 'primary', onClick: () => { UI.savePdf(s.number, doc()); return false; } });
    UI.modal({ title: (fresh ? '✓ Saved · ' : '') + s.number, wide: true, body: `<div class="actions" style="margin-bottom:10px"><div class="seg"><button class="on" data-f="a4">A4 invoice</button><button data-f="thermal">Thermal receipt (80mm)</button></div></div>
      <iframe id="prev" sandbox="" style="width:100%;height:60vh;border:1px solid var(--border);border-radius:8px;background:#fff"></iframe>`, actions,
      onMount: ov => { const f = ov.querySelector('#prev'); const set = () => f.srcdoc = doc(); set(); ov.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { format = b.dataset.f; ov.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); set(); }); } });
  }
};
