Pages.inventory = {
  state: { q: '', cat: '', filter: 'all', sort: 'name' },
  query() {
    const st = this.state; const q = '%' + st.q.toLowerCase() + '%';
    let where = "p.active=1 AND (lower(p.name) LIKE ? OR lower(p.sku) LIKE ? OR lower(p.color) LIKE ? OR p.name_ar LIKE ? OR lower(COALESCE(p.brand,'')) LIKE ? OR lower(COALESCE(p.location,'')) LIKE ? OR lower(COALESCE(p.attrs,'')) LIKE ? OR p.barcode=?)"; const args = [q, q, q, q, q, q, q, st.q.trim()];
    if (st.cat) { where += ' AND p.category_id=?'; args.push(st.cat); }
    if (st.filter === 'low') where += ' AND p.qty<=p.min_stock'; if (st.filter === 'out') where += ' AND p.qty<=0'; if (st.filter === 'in') where += ' AND p.qty>p.min_stock';
    const order = { name: 'p.name', qty: 'p.qty ASC', value: 'p.qty*p.cost DESC', margin: '(p.price-p.cost)/NULLIF(p.price,0) DESC' }[st.sort];
    return DB.all(`SELECT p.*, c.name cat, (SELECT MAX(s.date) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.product_id=p.id AND s.status='posted') last_sold FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE ${where} ORDER BY ${order}`, args);
  },
  render(el, params) {
    const { esc, money, qty, icon, pct } = UI; const st = this.state; const cost = S.can('costs');
    if (params.filter) st.filter = params.filter;
    const cats = DB.all('SELECT * FROM categories ORDER BY name');
    const sum = DB.one('SELECT COUNT(*) n, SUM(CASE WHEN qty>0 THEN qty*cost ELSE 0 END) v, SUM(CASE WHEN qty>0 THEN qty*price ELSE 0 END) r, SUM(qty<=0) outn, SUM(qty>0 AND qty<=min_stock) lown FROM products WHERE active=1');
    el.innerHTML = `<div class="page-head"><div><h1>Inventory</h1><p>${sum.n} products across ${cats.length} categories. Quantities update automatically with every sale and purchase.</p></div>
      <div class="actions">${S.can('settings') ? `<button class="btn" id="tpl">${icon('download')} Excel template</button><button class="btn" id="imp">${icon('upload')} Import from Excel</button><button class="btn" id="phimp">${icon('upload')} ${I18N.tr('Import photos')}</button>` : ''}<button class="btn" id="xls">${icon('download')} Export to Excel</button><button class="btn" id="pdf">${icon('print')} Stock report</button><button class="btn" id="catalogBtn">${icon('book')} Catalog</button>${cost ? `<button class="btn primary" id="new">${icon('plus')} New product</button>` : ''}</div></div>
      <div class="tiles">${cost ? `<div class="tile"><div class="t-label">Stock value at cost</div><div class="t-value">${money(sum.v)}</div></div><div class="tile"><div class="t-label">Stock value at selling price</div><div class="t-value">${money(sum.r)}</div><div class="t-sub">Potential gross profit ${money(sum.r - sum.v)}</div></div>` : ''}
        <div class="tile"><div class="t-label">Low stock</div><div class="t-value" style="color:var(--warn)">${sum.lown}</div><div class="t-sub">At or below minimum level</div></div><div class="tile"><div class="t-label">Out of stock</div><div class="t-value" style="color:var(--bad)">${sum.outn}</div><div class="t-sub">Zero or negative quantity</div></div></div>
      <div class="card"><div class="card-h"><div class="actions"><div class="search"><span>${icon('search')}</span><input class="input" id="q" placeholder="Search name, code, color" value="${esc(st.q)}"></div>
        <select class="input" id="cat" style="width:200px"><option value="">All categories</option>${cats.map(c => `<option value="${c.id}" ${st.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <div class="seg">${[['all', 'All'], ['in', 'In stock'], ['low', 'Low'], ['out', 'Out']].map(([k, l]) => `<button data-f="${k}" class="${st.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <select class="input" id="sort" style="width:170px">${[['name', 'Sort: Name'], ['qty', 'Sort: Lowest qty'], ['value', 'Sort: Highest value'], ['margin', 'Sort: Best margin']].filter(o => cost || o[0] === 'name' || o[0] === 'qty').map(([k, l]) => `<option value="${k}" ${st.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="table-wrap" id="tbl" style="max-height:calc(100vh - 330px)"></div></div>`;
    const draw = () => {
      const rows = this.query();
      el.querySelector('#tbl').innerHTML = rows.length ? `<table class="t"><thead><tr><th></th><th>Code</th><th>Product</th><th>Category</th><th class="num">On hand</th>${cost ? '<th class="num">Avg cost</th>' : ''}<th class="num">Price</th>${cost ? '<th class="num">Margin</th><th class="num">Value</th>' : ''}<th>Status</th></tr></thead><tbody>
        ${rows.map(p => `<tr class="click" data-id="${p.id}"><td style="width:50px">${UI.thumb(p)}</td><td class="muted">${esc(p.sku)}</td><td><b style="font-weight:600">${esc(p.name)}</b>${p.name_ar ? ` <span class="muted small" dir="rtl">${esc(p.name_ar)}</span>` : ''}<div class="small muted">${[p.color, p.brand, S.dims(p), p.location ? '📍' + p.location : ''].filter(Boolean).map(esc).join(' · ')}</div></td><td>${esc(p.cat || '')}</td><td class="num"><b>${qty(p.qty)}</b> <span class="muted small">${esc(p.unit)}</span></td>
        ${cost ? `<td class="num">${money(p.cost)}</td>` : ''}<td class="num">${money(p.price)}</td>${cost ? `<td class="num">${p.price ? pct((p.price - p.cost) / p.price) : '—'}</td><td class="num">${money(Math.max(p.qty, 0) * p.cost)}</td>` : ''}<td>${UI.stockBadge(p)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No products match these filters.</div>';
    };
    el.querySelector('#q').oninput = e => { st.q = e.target.value; draw(); };
    el.querySelector('#cat').onchange = e => { st.cat = e.target.value; draw(); };
    el.querySelector('#sort').onchange = e => { st.sort = e.target.value; draw(); };
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { st.filter = b.dataset.f; el.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    el.querySelector('#tbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) this.open(tr.dataset.id); });
    if (el.querySelector('#new')) el.querySelector('#new').onclick = () => this.edit({});
    if (el.querySelector('#imp')) el.querySelector('#imp').onclick = () => Importer.pickFile();
    if (el.querySelector('#phimp')) el.querySelector('#phimp').onclick = () => this.importPhotos();
    if (el.querySelector('#tpl')) el.querySelector('#tpl').onclick = () => Importer.downloadTemplate();
    el.querySelector('#catalogBtn').onclick = () => Catalog.open();
    el.querySelector('#xls').onclick = () => Importer.exportAll();
    el.querySelector('#pdf').onclick = () => {
      const rows = this.query(); const tot = rows.reduce((s, p) => s + Math.max(p.qty, 0) * p.cost, 0);
      UI.savePdf('Stock_report_' + S.today(), UI.wrapDoc(`<div class="doc"><div class="head"><div>${UI.docLogo()}<div class="brand">${esc(S.setting('store_name'))}</div><div class="muted">Stock report</div></div><div class="title">INVENTORY<div class="muted" style="font-size:12px;font-weight:400">${UI.fdate(S.today())}</div></div></div>
        <table><thead><tr><th>Code</th><th>Product</th><th>Category</th><th class="num">Qty</th>${cost ? '<th class="num">Cost</th><th class="num">Value</th>' : ''}<th class="num">Price</th></tr></thead><tbody>${rows.map(p => `<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td><td>${esc(p.cat || '')}</td><td class="num">${qty(p.qty)}</td>${cost ? `<td class="num">${money(p.cost)}</td><td class="num">${money(Math.max(p.qty, 0) * p.cost)}</td>` : ''}<td class="num">${money(p.price)}</td></tr>`).join('')}</tbody></table>
        ${cost ? `<table class="tot"><tr class="g"><td>Total stock value</td><td class="num">${money(tot)}</td></tr></table>` : ''}</div>`, 'Stock report'));
    };
    draw();
    if (params.id) this.open(params.id);
  },
  open(id) {
    const { esc, money, qty, fdate, icon } = UI; const p = DB.one('SELECT p.*, c.name cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=?', [id]); const cost = S.can('costs');
    const moves = DB.all('SELECT m.*, u.username FROM stock_moves m LEFT JOIN users u ON u.id=m.user_id WHERE product_id=? ORDER BY date DESC, created_at DESC LIMIT 60', [id]);
    const sold90 = DB.val("SELECT COALESCE(SUM(si.qty),0) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.product_id=? AND s.status='posted' AND s.date>=?", [id, S.localDate(new Date(Date.now() - 90 * 864e5))]);
    const typeL = { sale: ['Sale', 'info'], purchase: ['Purchase', 'good'], adjust: ['Adjustment', 'warn'], opening: ['Opening', 'neutral'], import: ['Imported', 'neutral'], return: ['Return', 'neutral'] };
    UI.modal({ title: p.name, wide: true, body: `<div class="tiles" style="margin-bottom:14px"><div class="tile"><div class="t-label">On hand</div><div class="t-value">${qty(p.qty)} <span class="small muted">${esc(p.unit)}</span></div><div class="t-sub">${UI.stockBadge(p)}</div></div>
        <div class="tile"><div class="t-label">Selling price</div><div class="t-value">${money(p.price)}</div>${cost ? `<div class="t-sub">Avg cost ${money(p.cost)}</div>` : ''}</div><div class="tile"><div class="t-label">Sold, last 90 days</div><div class="t-value">${qty(sold90)}</div><div class="t-sub">≈ ${qty(Math.round(sold90 / 3 * 10) / 10)} per month</div></div></div>
        <div style="display:flex;gap:16px;align-items:flex-start;margin-bottom:8px">${p.image ? `<img src="${esc(UI.imgSrc(p.image))}" style="width:120px;height:120px;object-fit:contain;border:1px solid var(--border);border-radius:10px;background:#fff">` : ''}
        <div style="line-height:1.7">${p.name_ar ? `<div dir="rtl" style="font-weight:600">${esc(p.name_ar)}</div>` : ''}<div class="small muted">${[p.sku, p.cat, p.brand, p.color, S.dims(p), p.weight ? p.weight + ' kg' : '', p.location ? '📍 ' + p.location : ''].filter(Boolean).map(esc).join(' · ')}</div>
        ${(() => { let a = {}; try { a = JSON.parse(p.attrs || '{}'); } catch (e) { } const cf = S.customFields(); const items = cf.filter(c => a[c.key]).map(c => `<span class="badge neutral">${esc(c.label)}: ${esc(a[c.key])}</span>`); return items.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${items.join('')}</div>` : ''; })()}
        ${p.description ? `<div class="small" style="margin-top:4px">${esc(p.description)}</div>` : ''}${p.notes ? `<div class="small muted">${esc(p.notes)}</div>` : ''}</div></div>
        <h3 style="margin:14px 0 8px">Stock movements</h3><div class="table-wrap" style="max-height:300px;border:1px solid var(--border);border-radius:8px"><table class="t"><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th class="num">Qty</th>${cost ? '<th class="num">Unit cost</th>' : ''}<th>By</th></tr></thead><tbody>
        ${moves.map(m => `<tr><td>${fdate(m.date)}</td><td>${UI.badge((typeL[m.type] || [m.type])[0], (typeL[m.type] || [0, 'neutral'])[1])}</td><td>${esc(m.ref_number || m.note || '')}</td><td class="num" style="color:${m.qty < 0 ? 'var(--bad)' : 'var(--good)'}">${m.qty > 0 ? '+' : ''}${qty(m.qty)}</td>${cost ? `<td class="num">${money(m.unit_cost)}</td>` : ''}<td class="muted">${esc(m.username || '')}</td></tr>`).join('')}</tbody></table></div>`,
      actions: cost ? [{ label: 'Archive', cls: 'danger', onClick: async () => { if (await UI.confirmBox('Archive product?', 'It will be hidden from lists and the point of sale. History is kept.', 'Archive', true)) { DB.update('products', id, { active: 0 }); S.audit('product.archive', p.name); App.route(); } } },
        { label: 'Adjust stock', onClick: (ov, close) => { close(); this.adjust(p); return false; } }, { label: 'Edit', cls: 'primary', onClick: (ov, close) => { close(); this.edit(p); return false; } }] : [] });
  },
  edit(p) {
    const { esc } = UI; const cats = DB.all('SELECT name FROM categories ORDER BY name'); const isNew = !p.id; const margin = +S.setting('default_margin');
    const sups = DB.all("SELECT name FROM partners WHERE type='supplier' AND active=1 ORDER BY name"); const brands = DB.all("SELECT DISTINCT brand FROM products WHERE brand<>'' ORDER BY brand");
    const colors = DB.all("SELECT DISTINCT color FROM products WHERE color<>'' ORDER BY color");
    const supName = p.supplier_id ? DB.val('SELECT name FROM partners WHERE id=?', [p.supplier_id]) : '';
    const attrs = (() => { try { return JSON.parse(p.attrs || '{}'); } catch (e) { return {}; } })(); const cf = S.customFields();
    let image = p.image || null, pendingImg = null;
    const f = (name, label, val, extra = '') => `<label class="field"><span>${label}</span><input class="input" name="${name}" value="${esc(val ?? '')}" ${extra}></label>`;
    const cfInput = c => c.type === 'list' ? `<label class="field"><span>${esc(c.label)}</span><select class="input" data-cf="${esc(c.key)}"><option value=""></option>${(c.options || []).map(o => `<option ${attrs[c.key] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`
      : `<label class="field"><span>${esc(c.label)}</span><input class="input" data-cf="${esc(c.key)}" value="${esc(attrs[c.key] ?? '')}" ${c.type === 'number' ? 'inputmode="decimal"' : ''}></label>`;
    UI.modal({ title: isNew ? 'New product' : 'Edit ' + p.name, wide: true, body: `<div style="display:grid;grid-template-columns:150px 1fr;gap:18px">
      <div><div class="img-drop" id="imgDrop">${image ? `<img src="${esc(UI.imgSrc(image))}">` : '<span class="muted small" style="text-align:center">Add photo</span>'}</div><div class="small muted" style="margin-top:6px;text-align:center"><a id="imgPick">Choose photo…</a>${image ? ' · <a id="imgRm">Remove</a>' : ''}</div></div>
      <div class="grid g3">${f('name', 'Name *', p.name, 'style="font-weight:600"')}${f('name_ar', 'Arabic name', p.name_ar, 'dir="rtl"')}
      <label class="field"><span>Category</span><input class="input" name="category" list="catlist" value="${esc(p.cat || '')}"><datalist id="catlist">${cats.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist></label>
      ${f('brand', 'Brand', p.brand, 'list="brandlist"')}<datalist id="brandlist">${brands.map(b => `<option value="${esc(b.brand)}">`).join('')}</datalist>
      ${f('color', 'Color / finish', p.color, 'list="colorlist"')}<datalist id="colorlist">${colors.map(c => `<option value="${esc(c.color)}">`).join('')}</datalist>
      ${f('sku', 'Code (SKU)', p.sku, 'placeholder="Auto"')}${f('barcode', 'Barcode', p.barcode)}
      <label class="field"><span>Unit</span><select class="input" name="unit">${['pcs', 'box', 'm', 'kg', 'bar', 'roll', 'set', 'tube', 'sheet', 'pack'].map(u => `<option ${p.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
      ${f('location', 'Shelf / location', p.location, 'placeholder="e.g. A-3"')}</div></div>
      <h3 style="margin:18px 0 8px">Size</h3><div class="grid g4">${f('dim_length', 'Length', p.dim_length)}${f('dim_width', 'Width', p.dim_width)}${f('dim_height', 'Thickness / height', p.dim_height)}
        <label class="field"><span>Size unit</span><select class="input" name="dim_unit">${['mm', 'cm', 'm', 'inch'].map(u => `<option ${(p.dim_unit || 'mm') === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>${f('weight', 'Weight (kg)', p.weight)}</div>
      <h3 style="margin:18px 0 8px">Price &amp; stock</h3><div class="grid g4">${f('cost', 'Cost ($)', p.cost)}${f('price', 'Selling price ($)', p.price, `placeholder="Auto: cost + ${margin}%"`)}${f('wholesale_price', 'Wholesale price ($)', p.wholesale_price)}
        ${f('min_stock', 'Minimum stock (alert level)', p.min_stock ?? S.setting('low_stock_default'))}${isNew ? f('qty', 'Opening quantity', 0) : ''}
        <label class="field"><span>Main supplier</span><input class="input" name="supplier" list="suplist" value="${esc(supName || '')}"><datalist id="suplist">${sups.map(s => `<option value="${esc(s.name)}">`).join('')}</datalist></label></div>
      ${cf.length ? `<h3 style="margin:18px 0 8px">More details</h3><div class="grid g4">${cf.map(cfInput).join('')}</div>` : ''}
      <label class="field" style="margin-top:14px"><span>Description</span><textarea class="input" name="description" rows="2">${esc(p.description || '')}</textarea></label>
      <label class="field" style="margin-top:10px"><span>Internal notes</span><input class="input" name="notes" value="${esc(p.notes || '')}"></label>
      ${S.can('settings') ? '<div class="small muted" style="margin-top:8px">Need another field (e.g. glass type, series, origin)? Add it in Settings → Product fields.</div>' : ''}<div class="err-msg"></div>`,
      onMount: ov => {
        const show = () => { ov.querySelector('#imgDrop').innerHTML = pendingImg ? `<img src="${pendingImg.url}">` : image ? `<img src="${esc(UI.imgSrc(image))}">` : '<span class="muted small">Add photo</span>'; };
        const pick = async () => { const fl = await UI.openFile('.png,.jpg,.jpeg,.webp,.gif,.bmp', [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }]); if (!fl) return; const sm = await UI.shrinkImage(fl.bytes, fl.name); pendingImg = { bytes: fl.bytes, name: fl.name, url: sm.dataUrl }; show(); };
        ov.querySelector('#imgDrop').onclick = pick; ov.querySelector('#imgPick').onclick = pick;
        const rm = ov.querySelector('#imgRm'); if (rm) rm.onclick = () => { image = null; pendingImg = null; show(); };
        const drop = ov.querySelector('#imgDrop'); drop.addEventListener('dragover', e => e.preventDefault());
        drop.addEventListener('drop', async e => { e.preventDefault(); const file = e.dataTransfer.files[0]; if (!file) return; const bytes = new Uint8Array(await file.arrayBuffer()); const sm = await UI.shrinkImage(bytes, file.name); pendingImg = { bytes, name: file.name, url: sm.dataUrl }; show(); });
      },
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Save', cls: 'primary', onClick: async (ov) => {
        const d = UI.formData(ov); d.id = p.id; delete d.undefined;
        const at = Object.assign({}, attrs); ov.querySelectorAll('[data-cf]').forEach(i => { if (i.value !== '') at[i.dataset.cf] = i.value; else delete at[i.dataset.cf]; }); d.attrs = at;
        if (String(d.price ?? '').trim() === '' && d.cost) d.price = S.r2(+d.cost * (1 + margin / 100));
        d.image = image;
        const id = S.saveProduct(d);
        if (pendingImg) { const ref = await UI.storeProductImage(id, pendingImg.bytes, pendingImg.name); DB.update('products', id, { image: ref }); }
        UI.toast('Product saved', 'ok'); App.route(); setTimeout(() => this.open(id), 50);
      } }] });
  },
  adjust(p) {
    UI.modal({ title: 'Adjust stock · ' + p.name, body: `<p class="muted">Current quantity: <b>${UI.qty(p.qty)} ${UI.esc(p.unit)}</b>. Use this after a physical count, breakage or a return to supplier.</p>
      <div class="grid g2"><label class="field"><span>Mode</span><select class="input" name="mode"><option value="set">Set counted quantity</option><option value="add">Add (+)</option><option value="remove">Remove (−)</option></select></label>
      <label class="field"><span>Quantity</span><input class="input" name="q"></label><label class="field" style="grid-column:span 2"><span>Reason *</span><select class="input" name="reason"><option>Physical count</option><option>Opening stock correction</option><option>Broken / damaged</option><option>Returned to supplier</option><option>Customer return</option><option>Free sample / gift</option><option>Other</option></select></label></div><div class="err-msg"></div>`,
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Apply', cls: 'primary', onClick: ov => {
        const d = UI.formData(ov); const q = +d.q; if (isNaN(q) || d.q === '') throw new Error('Enter a quantity.');
        const delta = d.mode === 'set' ? S.r2(q - p.qty) : d.mode === 'add' ? q : -q; if (!delta) throw new Error('No change.');
        S.adjustStock(p.id, delta, d.reason, d.reason === 'Opening stock correction' ? 'opening' : 'adjust'); UI.toast('Stock updated', 'ok'); App.route();
      } }] });
  },
  // Which products each photo of a pack goes to (by words in the product name).
  photoPlan(pack) {
    const norm = x => ' ' + String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    const rules = (pack.rules || []).filter(r => pack.photos[r.photo]); const plan = new Map();
    DB.all('SELECT id, sku, name, color, image FROM products WHERE active=1 ORDER BY name').forEach(p => {
      const n = norm(p.name); const r = rules.find(r => r.any.some(ws => ws.every(w => n.includes(String(w).toLowerCase()))));
      if (r) { if (!plan.has(r.photo)) plan.set(r.photo, []); plan.get(r.photo).push(p); }
    });
    return plan;
  },
  async applyPack(pack, rep, plan) {
    plan = plan || this.photoPlan(pack); let n = 0;
    const bytesOf = u => { const b = atob(u.split(',')[1]); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
    for (const [ph, ps] of plan) { const bytes = bytesOf(pack.photos[ph]);
      for (const p of ps) { if (p.image && !rep) continue; const ref = await UI.storeProductImage(p.id, bytes, ph + '.jpg'); DB.update('products', p.id, { image: ref }); n++; } }
    return n;
  },
  // A photo pack (.json made from the shop's own photos) gives each matching product its photo.
  async importPhotos() {
    const T = I18N.tr, esc = UI.esc;
    const fl = await UI.openFile('.json,application/json', [{ name: 'Photo pack', extensions: ['json'] }]); if (!fl) return;
    let pack; try { pack = JSON.parse(new TextDecoder().decode(fl.bytes)); } catch (e) { pack = null; }
    if (!pack || pack.type !== 'hammoud-photos' || !pack.rules || !pack.photos) { UI.toast(T('This is not a photo pack.'), 'bad'); return; }
    const plan = this.photoPlan(pack);
    const total = [...plan.values()].reduce((a, l) => a + l.length, 0), had = [...plan.values()].flat().filter(p => p.image).length;
    if (!total) { UI.toast(T('No product matches the photos in this pack.'), 'bad'); return; }
    UI.modal({ title: T('Import photos'), wide: true, body: `<p>${total} ${T('products get a photo')} (${plan.size} ${T('photos')}).${had ? ` ${had} ${T('of them already have a photo.')}` : ''}</p>
      ${had ? `<label class="chk"><input type="checkbox" name="replace"> <span>${T('Replace the photos they already have')}</span></label>` : ''}
      <div style="max-height:52vh;overflow:auto;margin-top:10px;display:grid;gap:8px">${[...plan.entries()].map(([ph, ps]) => `<div style="display:flex;gap:12px;align-items:center;border:1px solid var(--border);border-radius:10px;padding:8px">
        <img src="${pack.photos[ph]}" style="width:64px;height:64px;object-fit:contain;border-radius:8px;background:#f3f5f8;flex:0 0 64px" alt="">
        <div class="small" style="line-height:1.5">${ps.map(p => `<span class="muted">${esc(p.sku || '')}</span> ${esc(p.name)}${p.image ? ' <span class="muted">●</span>' : ''}`).join('<br>')}</div></div>`).join('')}</div>
      <p class="small muted" style="margin-top:8px">${T('Photos are saved on this device. Import the same pack on the PC, the tablet and the iPhone.')}</p><div class="err-msg"></div>`,
      actions: [{ label: T('Cancel'), onClick: () => { } }, { label: T('Import photos'), cls: 'primary', onClick: async ov => {
        const rep = !!(ov.querySelector('[name=replace]') || {}).checked; const n = await this.applyPack(pack, rep, plan);
        S.audit && S.audit('inventory.import_photos', n + ' products');
        UI.toast(n + ' ' + T('photos added'), 'ok'); App.route();
      } }] });
  }

};
