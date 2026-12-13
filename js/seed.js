/* Demo data: products come from the client's real stock export; 6 months of history is simulated
   so the dashboard, reports and forecasts have something to show. Clearly marked as demo in Settings. */
window.Seed = (function () {
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const R = rng(20261209);
  const pick = a => a[Math.floor(R() * a.length)];
  const between = (a, b) => a + R() * (b - a);
  const ds = d => d.toISOString().slice(0, 10);
  function roundPrice(v) { return v >= 2 ? Math.round(v * 4) / 4 : Math.max(0.05, Math.round(v * 20) / 20); }
  function weighted(items, w) { const tot = w.reduce((a, b) => a + b, 0); let r = R() * tot; for (let i = 0; i < items.length; i++) { r -= w[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; }

  async function users() {
    await S.createUser({ username: 'admin', full_name: 'Mohammad Hammoud', role: 'owner', password: 'admin123' });
    await S.createUser({ username: 'manager', full_name: 'Store Manager', role: 'manager', password: 'manager123' });
    await S.createUser({ username: 'cashier', full_name: 'Front Desk', role: 'cashier', password: 'cashier123' });
  }

  async function run({ demoHistory = true } = {}) {
    await users();
    S.user = DB.one("SELECT * FROM users WHERE username='admin'");
    S.setSetting('demo_data', demoHistory ? '1' : '0');
    const start = new Date('2026-06-01T00:00:00'); const end = new Date(); end.setHours(0, 0, 0, 0);
    const openDate = '2026-05-31';

    // ---------- products ----------
    const prods = [];
    DB.tx(() => {
      SEED_PRODUCTS.forEach((sp, i) => {
        const cost = sp.cost > 0 ? sp.cost : 1;
        const markup = sp.cat === 'Silicone & Sealants' ? between(1.28, 1.4) : sp.cost < 1 ? between(1.6, 2.0) : between(1.45, 1.72);
        const id = DB.insert('products', { sku: 'HM-' + String(i + 1).padStart(4, '0'), name: sp.name, category_id: S.categoryId(sp.cat), color: sp.color, unit: sp.unit,
          cost, price: roundPrice(cost * markup), qty: 0, min_stock: cost < 0.5 ? 8 : cost < 2 ? 3 : 1, notes: sp.cost > 0 ? '' : 'Cost to be confirmed (was 0 in old system)' });
        prods.push({ id, name: sp.name, cat: sp.cat, final: sp.qty, cost, frac: !Number.isInteger(sp.qty) || cost > 10, w: Math.sqrt(sp.qty + 2) * (sp.qty > 0 ? 1 : 0.6), sold: 0, bought: 0 });
      });
    });

    // ---------- partners ----------
    const customers = ['Abou Ali Contracting', 'Karim Haddad (Glass Works)', 'Nour Construction SARL', 'Fadi Khoury', 'Cedar View Apartments', 'Hassan Aluminium Workshop', 'Rami Saleh', 'Bilal Mansour Contracting', 'Ziad Fakhoury', 'Al Waha Kitchens']
      .map((n, i) => S.savePartner({ type: 'customer', name: n, phone: '+961 ' + (i % 2 ? '71 ' : '03 ') + String(Math.floor(R() * 900000) + 100000).replace(/(\d{3})(\d{3})/, '$1 $2'), address: pick(['Beirut', 'Saida', 'Tyre', 'Nabatieh', 'Jounieh', 'Baabda', 'Aley']) }));
    const walkin = S.walkInId();
    const suppliers = ['Gulf Aluminium Profiles Co.', 'Levant Hardware Trading', 'Sealant & Chemicals Distribution', 'Orient Glass Accessories']
      .map((n, i) => S.savePartner({ type: 'supplier', name: n, phone: '+961 1 ' + (300100 + i * 1111), address: pick(['Dora, Beirut', 'Choueifat', 'Zahle', 'Tripoli']) }));
    if (!demoHistory) { DB.tx(() => prods.forEach(p => { if (p.final) { DB.run('UPDATE products SET qty=? WHERE id=?', [p.final, p.id]); DB.insert('stock_moves', { date: S.today(), product_id: p.id, qty: p.final, type: 'opening', unit_cost: p.cost, note: 'Opening stock (import)' }); } })); await DB.saveNow(); return; }

    // ---------- simulate events ----------
    const events = [];
    const days = Math.round((end - start) / 864e5);
    for (let d = 0; d <= days; d++) {
      const day = new Date(start.getTime() + d * 864e5); const date = ds(day); const dow = day.getDay(); const mday = day.getDate();
      const growth = 1 + d / days * 0.4; const sat = dow === 6 ? 0.7 : 1;
      const nSales = Math.round(between(8, 13) * growth * sat * (d === days ? 0.6 : 1));
      for (let k = 0; k < (dow === 0 ? 0 : nSales); k++) { // closed Sundays
        const contractor = R() < 0.32; const lines = contractor ? 2 + Math.floor(R() * 5) : 1 + Math.floor(R() * 3);
        const items = []; const used = new Set();
        for (let l = 0; l < lines; l++) {
          const p = weighted(prods, prods.map(x => x.w)); if (used.has(p.id)) continue; used.add(p.id);
          let q = p.frac ? Math.round(between(0.2, 1.2) * 10) / 10 || 0.5 : Math.max(1, Math.round(between(1, contractor ? 14 : 5) * (p.cost < 0.5 ? 4 : 1)));
          items.push({ p, qty: q });
        }
        const hour = 8 + Math.floor(R() * 10), min = Math.floor(R() * 60);
        events.push({ date, t: hour * 60 + min, type: 'sale', contractor, items });
      }
      if (mday === 1) events.push({ date, t: 600, type: 'exp', cat: 'Rent', amt: 550, note: 'Shop rent' });
      if (mday === 3) events.push({ date, t: 601, type: 'exp', cat: 'Generator', amt: Math.round(between(140, 190)), note: 'Generator subscription' });
      if (mday === 5) events.push({ date, t: 602, type: 'exp', cat: 'Electricity', amt: Math.round(between(45, 70)), note: 'EDL bill' });
      if (mday === 6) events.push({ date, t: 603, type: 'exp', cat: 'Telecom & Internet', amt: 35, note: 'Internet + mobile lines' });
      if (mday === 28) events.push({ date, t: 1000, type: 'exp', cat: 'Salaries', amt: 1300, note: 'Monthly salaries (2 employees)' });
      if (dow === 2 || dow === 5) events.push({ date, t: 900, type: 'exp', cat: 'Transport & Fuel', amt: Math.round(between(15, 40)), note: 'Delivery fuel' });
      if (R() < 0.03) events.push({ date, t: 905, type: 'exp', cat: 'Maintenance', amt: Math.round(between(20, 120)), note: pick(['Cutting machine repair', 'Shop maintenance', 'Drill replacement parts']) });
      if (dow === 1 || dow === 4) events.push({ date, t: 480, type: 'purchase' });
      if (dow === 3 && R() < 0.8) events.push({ date, t: 700, type: 'collect' });
      if (mday === 15) events.push({ date, t: 1100, type: 'paysup' });
      if (mday === 30 || (mday === 29 && day.getMonth() === 1)) events.push({ date, t: 1150, type: 'withdraw' });
    }
    events.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.t - b.t);

    // total sold per product, so opening stock + purchases - sales = today's real quantity
    events.filter(e => e.type === 'sale').forEach(e => e.items.forEach(i => { i.p.sold += i.qty; }));
    // opening stock & owner capital
    let openVal = 0; const buyPlan = new Map();
    prods.forEach(p => { const toBuy = Math.round(p.sold * between(0.55, 0.85) * (p.frac ? 10 : 1)) / (p.frac ? 10 : 1); buyPlan.set(p.id, toBuy); p.opening = Math.round((p.final + p.sold - toBuy) * 100) / 100; openVal += p.opening * p.cost; });
    DB.tx(() => prods.forEach(p => { DB.run('UPDATE products SET qty=? WHERE id=?', [p.opening, p.id]); DB.insert('stock_moves', { date: openDate, product_id: p.id, qty: p.opening, type: 'opening', unit_cost: p.cost, note: 'Opening stock', user_id: S.user.id, created_at: openDate + 'T08:00:00Z' }); }));
    S.setSetting('opening_capital', S.r2(openVal));
    S.addCash({ date: openDate, direction: 'in', amount: 3000, category: 'Owner deposit', note: 'Opening cash' });

    // purchases spread the buy plan over the period
    const purchaseDays = events.filter(e => e.type === 'purchase'); const perPurchase = new Map();
    prods.forEach(p => { let left = buyPlan.get(p.id); if (left <= 0) return; const chunks = Math.max(1, Math.min(6, Math.round(left / (p.frac ? 1 : 12)))); for (let c = 0; c < chunks; c++) { const ev = purchaseDays[Math.floor(R() * purchaseDays.length)]; const q = c === chunks - 1 ? left : Math.round(left / (chunks - c) * (p.frac ? 10 : 1)) / (p.frac ? 10 : 1); left = Math.round((left - q) * 100) / 100; if (q > 0) { if (!perPurchase.has(ev)) perPurchase.set(ev, []); perPurchase.get(ev).push({ p, qty: q }); } } });

    let n = 0, pn = 0; const rate = 1.0;
    for (const e of events) {
      const ts = e.date + 'T' + String(Math.floor(e.t / 60)).padStart(2, '0') + ':' + String(e.t % 60).padStart(2, '0') + ':00';
      if (e.type === 'sale') {
        const cust = e.contractor ? pick(customers) : walkin;
        const items = e.items.map(i => ({ product_id: i.p.id, qty: i.qty, price: DB.val('SELECT price FROM products WHERE id=?', [i.p.id]) }));
        const sub = items.reduce((s, i) => s + i.qty * i.price, 0);
        const discount = e.contractor && sub > 80 ? Math.round(sub * pick([0, 0.03, 0.05])) : 0;
        const total = sub - discount;
        const paid = e.contractor && R() < 0.35 ? Math.round(total * pick([0, 0.3, 0.5])) : undefined;
        const method = R() < 0.8 ? 'cash' : R() < 0.5 ? 'card' : 'transfer';
        S.createSale({ date: e.date, customer_id: cust, items, discount, paid, payment_method: method }, { allowNegative: true, silent: true, number: 'INV-2026-' + String(++n).padStart(5, '0'), created_at: new Date(ts).toISOString() });
      } else if (e.type === 'purchase' && perPurchase.has(e)) {
        const lines = perPurchase.get(e); const groups = {};
        lines.forEach(l => { const sup = suppliers[['Silicone & Sealants'].includes(l.p.cat) ? 2 : l.p.cat === 'Tempered Glass Fittings' ? 3 : ['Screws & Fasteners', 'Drill Bits & Discs', 'Rivets'].includes(l.p.cat) ? 1 : 0]; (groups[sup] = groups[sup] || []).push(l); });
        for (const sup in groups) {
          const items = groups[sup].map(l => ({ product_id: l.p.id, qty: l.qty, cost: Math.round(l.p.cost * between(0.98, 1.04) * rate * 100) / 100 }));
          const total = items.reduce((s, i) => s + i.qty * i.cost, 0);
          S.createPurchase({ date: e.date, supplier_id: sup, items, paid: R() < 0.6 ? undefined : Math.round(total * 0.5) }, { silent: true, number: 'PO-2026-' + String(++pn).padStart(5, '0') });
        }
      } else if (e.type === 'exp') {
        S.addCash({ date: e.date, direction: 'out', amount: e.amt, category: e.cat, note: e.note });
      } else if (e.type === 'collect') {
        for (const c of customers) { const b = S.partnerBalance(c); if (b > 20 && R() < 0.45) S.addCash({ date: e.date, direction: 'in', amount: Math.round(b * pick([0.5, 0.7, 1])), category: 'Customer payment', partner_id: c, note: 'Payment on account' }); }
      } else if (e.type === 'paysup') {
        for (const s of suppliers) { const b = S.partnerBalance(s); if (b > 0) S.addCash({ date: e.date, direction: 'out', amount: Math.round(b * 0.8), account: R() < 0.5 ? 'bank' : 'cash', category: 'Supplier payment', partner_id: s, note: 'Supplier settlement' }); }
      } else if (e.type === 'withdraw') {
        S.addCash({ date: e.date, direction: 'out', amount: 2200, category: 'Owner withdrawal', note: 'Owner monthly draw' });
      }
    }
    // a couple of stock adjustments for realism
    const broken = prods.find(p => p.name.toUpperCase().includes('TEMPERED') && p.final > 3);
    if (broken) { S.adjustStock(broken.id, -1, 'Broken during handling', 'adjust', '2026-11-18'); S.adjustStock(broken.id, 1, 'Recount correction', 'adjust', '2026-11-19'); }
    S.audit('demo.seed', 'Demo data created');
    S.user = null;
    await DB.saveNow();
  }
  return { run };
})();
