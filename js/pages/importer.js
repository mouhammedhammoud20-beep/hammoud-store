/* Excel template for products: download an empty template, fill it (pictures can be pasted into cells),
   import it back. The same format is used to export all products for bulk editing. */
window.Importer = (function () {
  const BASE = [
    ['sku', 'Code (SKU)', 'الرمز', 'HM-0301', 'Leave empty to create a code automatically. If the code already exists, that product is updated.'],
    ['barcode', 'Barcode', 'الباركود', '6291000123456', 'Optional. Scanning it in Point of Sale finds the product.'],
    ['name', 'Name *', 'الاسم *', 'DOULEB 2000 DOUBLE', 'Required. Products are matched by code first, then by name.'],
    ['name_ar', 'Arabic name', 'الاسم بالعربي', 'دولاب 2000 مزدوج', 'Shown in Arabic mode and in the Arabic catalog.'],
    ['category', 'Category', 'الفئة', 'Rollers & Wheels', 'New categories are created automatically.'],
    ['brand', 'Brand', 'الماركة', 'Soudal', ''],
    ['color', 'Color / finish', 'اللون', 'Black', ''],
    ['dim_length', 'Length', 'الطول', 6000, 'Numbers only.'],
    ['dim_width', 'Width', 'العرض', 40, ''],
    ['dim_height', 'Thickness / height', 'السماكة / الارتفاع', 1.2, ''],
    ['dim_unit', 'Size unit', 'وحدة القياس', 'mm', 'mm, cm, m or inch.'],
    ['weight', 'Weight (kg)', 'الوزن (كغ)', 3.2, ''],
    ['unit', 'Unit', 'الوحدة', 'pcs', 'pcs, box, m, kg, bar, roll, set, tube, sheet or pack.'],
    ['qty', 'Quantity on hand', 'الكمية', 25, 'For existing products this is treated as a stock count (the difference is recorded as an adjustment).'],
    ['min_stock', 'Minimum stock', 'الحد الأدنى', 5, 'Low-stock alert level.'],
    ['cost', 'Cost ($)', 'الكلفة ($)', 0.7, ''],
    ['price', 'Selling price ($)', 'سعر البيع ($)', 1.1, 'Empty = cost + default margin from Settings.'],
    ['wholesale_price', 'Wholesale price ($)', 'سعر الجملة ($)', 0.95, ''],
    ['location', 'Shelf / location', 'الرف / الموقع', 'A-3', 'Where it is kept in the shop or warehouse.'],
    ['supplier', 'Main supplier', 'المورد', 'Levant Hardware Trading', 'New suppliers are created automatically.'],
    ['description', 'Description', 'الوصف', 'Double roller for 2000 series sliding windows', 'Shown in the catalog.'],
    ['image', 'Picture', 'الصورة', 'HM-0301.jpg', 'EITHER paste a picture into this cell (Excel: Insert > Pictures > Place in Cell, or just paste it over the cell), OR type the picture file name and choose the pictures folder when importing.'],
  ];
  // other spellings we accept (old system exports, Odoo, Arabic)
  const ALIAS = { 'display name': 'name', 'product': 'name', 'product name': 'name', 'internal reference': 'sku', 'reference': 'sku', 'code': 'sku', 'sku': 'sku',
    'average cost': 'cost', 'avg cost': 'cost', 'cost': 'cost', 'quantity on hand': 'qty', 'qty': 'qty', 'quantity': 'qty', 'on hand': 'qty', 'sales price': 'price', 'price': 'price',
    'product category': 'category', 'uom': 'unit', 'unit of measure': 'unit', 'color': 'color', 'colour': 'color', 'image': 'image', 'photo': 'image' };
  const cols = () => [...BASE, ...S.customFields().map(c => ['cf:' + c.key, c.label, c.label, c.type === 'list' ? (c.options || [])[0] || '' : '', 'Extra field' + (c.type === 'list' ? '. Choices: ' + (c.options || []).join(', ') : '')])];
  const header = c => `${c[1]} | ${c[2]}`;

  function makeBook(rows) {
    const C = cols(); const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([C.map(header), ...rows]);
    ws['!cols'] = C.map(c => ({ wch: c[0] === 'name' || c[0] === 'description' ? 34 : c[0] === 'image' ? 18 : Math.max(12, Math.min(26, header(c).length * 0.7)) }));
    ws['!rows'] = [{ hpt: 30 }, ...Array.from({ length: Math.max(rows.length, 200) }, () => ({ hpt: 48 }))];
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length, 1), c: C.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    const ins = XLSX.utils.aoa_to_sheet([['Column | العمود', 'What to put | ماذا تكتب', 'Example | مثال'], ...C.map(c => [header(c), c[4], c[3]]), [],
      ['Pictures', 'Paste each picture into the Picture cell of its product row, or put the file name there and keep all pictures in one folder.', ''],
      ['Updating', 'Rows whose Code (or Name) already exists update that product. Empty cells keep the current value.', ''],
      ['Tip', 'Use Inventory > Export to Excel to get all current products in this same format, edit them, and import back.', '']]);
    ins['!cols'] = [{ wch: 34 }, { wch: 90 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, ins, 'Instructions');
    const lists = [['Categories', 'Units', 'Size units', 'Colors', 'Suppliers', ...S.customFields().filter(c => c.type === 'list').map(c => c.label)]];
    const L = [DB.all('SELECT name FROM categories ORDER BY name').map(r => r.name), ['pcs', 'box', 'm', 'kg', 'bar', 'roll', 'set', 'tube', 'sheet', 'pack'], ['mm', 'cm', 'm', 'inch'],
      DB.all("SELECT DISTINCT color FROM products WHERE color<>'' ORDER BY color").map(r => r.color), DB.all("SELECT name FROM partners WHERE type='supplier' ORDER BY name").map(r => r.name), ...S.customFields().filter(c => c.type === 'list').map(c => c.options || [])];
    for (let i = 0; i < Math.max(...L.map(l => l.length)); i++) lists.push(L.map(l => l[i] ?? ''));
    const ls = XLSX.utils.aoa_to_sheet(lists); ls['!cols'] = lists[0].map(() => ({ wch: 26 })); XLSX.utils.book_append_sheet(wb, ls, 'Lists');
    return wb;
  }
  async function save(wb, name) {
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return UI.saveBytes(name + '.xlsx', new Uint8Array(out), [{ name: 'Excel', extensions: ['xlsx'] }], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  const downloadTemplate = () => save(makeBook([]), 'Hammoud_products_template');
  function exportAll() {
    const C = cols(); const cost = S.can('costs');
    const ps = DB.all('SELECT p.*, c.name category, s.name supplier FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN partners s ON s.id=p.supplier_id WHERE p.active=1 ORDER BY p.name');
    const rows = ps.map(p => { let a = {}; try { a = JSON.parse(p.attrs || '{}'); } catch (e) { }
      return C.map(([k]) => k.startsWith('cf:') ? a[k.slice(3)] ?? '' : k === 'image' ? (p.image ? p.sku + '.jpg' : '') : k === 'cost' && !cost ? '' : p[k] ?? ''); });
    return save(makeBook(rows), 'Hammoud_products_' + S.today());
  }

  // ---------- import ----------
  function mapHeaders(hdr) {
    const C = cols(); const byEn = {}; C.forEach(c => { byEn[c[1].toLowerCase().replace(/\s*\*$/, '')] = c[0]; byEn[c[2].toLowerCase().replace(/\s*\*$/, '')] = c[0]; });
    return hdr.map(h => { const raw = String(h || '').trim(); if (!raw) return null; for (const part of raw.split('|').map(x => x.trim().toLowerCase().replace(/\s*\*$/, ''))) { if (byEn[part]) return byEn[part]; if (ALIAS[part]) return ALIAS[part]; } return null; });
  }
  async function pickFile() {
    const f = await UI.openFile('.xlsx,.xls,.csv', [{ name: 'Excel', extensions: ['xlsx', 'xls', 'csv'] }]); if (!f) return;
    const wb = XLSX.read(f.bytes, { type: 'array', bookFiles: true });
    const sheetName = wb.SheetNames.includes('Products') ? 'Products' : wb.SheetNames[0];
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', raw: true });
    let hi = aoa.findIndex(r => mapHeaders(r).includes('name')); if (hi < 0) return UI.toast('No products found. The sheet needs a "Name" or "Display Name" column.', 'err');
    const keys = mapHeaders(aoa[hi]);
    let pics = {}; try { pics = XlsxImages.extract(wb, sheetName); } catch (e) { console.warn(e); }
    const rows = [];
    for (let r = hi + 1; r < aoa.length; r++) {
      const o = { _row: r }; keys.forEach((k, i) => { if (k) { const v = aoa[r][i]; o[k] = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v; } });
      if (!o.name) continue; if (pics[r]) o._pic = pics[r]; rows.push(o);
    }
    if (!rows.length) return UI.toast('No products found. The sheet needs a "Name" or "Display Name" column.', 'err');
    const needFolder = rows.some(o => !o._pic && o.image && /\.(png|jpe?g|webp|gif|bmp)$/i.test(o.image));
    preview(f.name, rows, needFolder);
  }
  function findExisting(o) {
    if (o.sku) { const p = DB.one('SELECT * FROM products WHERE sku=?', [String(o.sku)]); if (p) return p; }
    return DB.one('SELECT * FROM products WHERE lower(name)=lower(?)', [String(o.name)]);
  }
  function preview(fname, rows, needFolder) {
    const { esc, money, qty } = UI; let folder = null;
    const ex = rows.filter(findExisting).length; const picN = rows.filter(o => o._pic).length;
    UI.modal({ title: 'Import ' + rows.length + ' products', wide: true, body: `<div class="tiles"><div class="tile"><div class="t-label">New products</div><div class="t-value">${rows.length - ex}</div></div><div class="tile"><div class="t-label">Products to update</div><div class="t-value">${ex}</div></div><div class="tile"><div class="t-label">Pictures found in the file</div><div class="t-value">${picN}</div><div class="t-sub" id="folderInfo">${needFolder ? 'Some rows name a picture file' : ''}</div></div></div>
      ${needFolder ? `<div class="card mb"><div class="card-b" style="display:flex;align-items:center;gap:12px;justify-content:space-between"><span>Some rows give a picture file name. Choose the folder that holds those pictures.</span><button class="btn" id="pickFolder">Choose pictures folder…</button></div></div>` : ''}
      <div class="grid g2 mb"><label class="field"><span>Quantities in the file</span><select class="input" name="qmode"><option value="set">Set as counted stock (recommended)</option><option value="add">Add to current stock (no supplier bill: record bills in Purchases)</option><option value="ignore">Ignore quantities</option></select></label>
      <label class="field"><span>File</span><input class="input" value="${esc(fname)}" readonly></label></div>
      <div class="table-wrap" style="max-height:300px;border:1px solid var(--border);border-radius:8px"><table class="t"><thead><tr><th></th><th>Name</th><th>Category</th><th class="num">Qty</th><th class="num">Price</th><th>Action</th></tr></thead><tbody>
      ${rows.slice(0, 200).map(o => `<tr><td>${o._pic ? '🖼' : ''}</td><td>${esc(o.name)}${o.name_ar ? ` <span class="muted small">${esc(o.name_ar)}</span>` : ''}</td><td>${esc(o.category || '')}</td><td class="num">${o.qty === '' || o.qty == null ? '' : qty(+o.qty)}</td><td class="num">${o.price ? money(o.price) : ''}</td><td>${findExisting(o) ? UI.badge('Update', 'info') : UI.badge('New', 'good')}</td></tr>`).join('')}</tbody></table></div><div class="err-msg"></div>`,
      onMount: ov => { const b = ov.querySelector('#pickFolder'); if (b) b.onclick = async () => { folder = await pickFolder(); if (folder) ov.querySelector('#folderInfo').textContent = Object.keys(folder).length + ' pictures in folder'; }; },
      actions: [{ label: 'Cancel', onClick: () => { } }, { label: 'Import', cls: 'primary', onClick: async ov => { const qmode = UI.formData(ov).qmode; const n = await apply(rows, qmode, folder, fname); UI.toast(n + ' products imported', 'ok'); App.route(); } }] });
  }
  async function pickFolder() {
    if (window.desktop) { const dir = UI.D(await window.desktop.openDir('Pictures folder')); return dir ? UI.D(await window.desktop.dirImages(dir)) : null; }
    return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.webkitdirectory = true; i.onchange = async () => { const o = {}; for (const f of i.files) if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)) o[f.name] = new Uint8Array(await f.arrayBuffer()); res(o); }; i.click(); });
  }
  async function apply(rows, qmode, folder, fname) {
    const margin = 1 + S.setting('default_margin') / 100; let n = 0;
    const lowerFolder = folder ? Object.fromEntries(Object.entries(folder).map(([k, v]) => [k.toLowerCase(), v])) : {};
    for (const o of rows) {
      const ex = findExisting(o); const has = k => o[k] !== undefined && o[k] !== '';
      const attrs = ex ? (() => { try { return JSON.parse(ex.attrs || '{}'); } catch (e) { return {}; } })() : {};
      Object.keys(o).filter(k => k.startsWith('cf:') && o[k] !== '').forEach(k => attrs[k.slice(3)] = String(o[k]));
      const base = ex ? { ...ex, category: DB.val('SELECT name FROM categories WHERE id=?', [ex.category_id]) || '' } : {};
      const d = { ...base, attrs };
      for (const k of ['sku', 'barcode', 'name', 'name_ar', 'category', 'brand', 'color', 'dim_length', 'dim_width', 'dim_height', 'dim_unit', 'weight', 'unit', 'min_stock', 'cost', 'price', 'wholesale_price', 'location', 'supplier', 'description']) if (has(k)) d[k] = o[k];
      if (d.unit && String(d.unit).toLowerCase() === 'units') d.unit = 'pcs';
      if (!ex && !has('price') && has('cost')) d.price = S.r2(+o.cost * margin);
      if (!ex) { d.qty = qmode === 'ignore' ? 0 : +o.qty || 0; if (!d.category) d.category = 'Uncategorized'; }
      d.id = ex ? ex.id : undefined; delete d.image;
      const id = S.saveProduct(d);
      if (ex && has('cost')) DB.update('products', id, { cost: +o.cost });
      if (ex && has('qty') && qmode !== 'ignore') { const cur = DB.val('SELECT qty FROM products WHERE id=?', [id]); const delta = S.r2(qmode === 'set' ? +o.qty - cur : +o.qty); if (delta) S.adjustStock(id, delta, (qmode === 'set' ? 'Imported count from ' : 'Imported stock from ') + fname, qmode === 'set' ? 'adjust' : 'import'); }
      let pic = o._pic; if (!pic && o.image && lowerFolder[String(o.image).toLowerCase()]) pic = { bytes: lowerFolder[String(o.image).toLowerCase()], name: String(o.image) };
      if (pic) { try { const ref = await UI.storeProductImage(id, pic.bytes, pic.name); DB.update('products', id, { image: ref }); } catch (e) { console.warn('picture', o.name, e); } }
      n++;
    }
    S.audit('import.products', `${n} from ${fname}`); return n;
  }
  return { downloadTemplate, exportAll, pickFile, cols };
})();
