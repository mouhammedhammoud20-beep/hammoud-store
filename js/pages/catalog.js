/* Product catalog: a designed, print-ready A4 PDF built from the inventory (cover, contents, category sections, back cover). */
window.Catalog = (() => {
  const { esc } = UI;
  const COLORS = { white: '#F7F7F5', black: '#1B1B1B', silver: '#C9CDD2', 'mat silver': '#B9BEC4', grey: '#8A9097', gray: '#8A9097', anthracite: '#3A3F44', gold: '#C9A13B', olive: '#556B2F', 'shiny stainless': '#E3E6E9', 'matt stainless': '#A3A8AD', champagne: '#D8C39A', bronze: '#8C6239', brown: '#6B4A2E', wood: '#9C6B3F', inox: '#B7BCC1', chrome: '#D9DDE1', red: '#C0392B', blue: '#1679B4', green: '#2E8B57', ivory: '#EFE8D6', beige: '#D9C7A7',
    'أبيض': '#F7F7F5', 'أسود': '#1B1B1B', 'فضي': '#C9CDD2', 'ذهبي': '#C9A13B', 'برونز': '#8C6239', 'بني': '#6B4A2E', 'رمادي': '#8A9097' };
  const swatch = c => { if (!c) return ''; const k = String(c).toLowerCase().trim(); const hex = COLORS[k] || Object.entries(COLORS).find(([n]) => k.includes(n))?.[1]; return hex ? `<i class="sw" style="background:${hex}"></i>` : ''; };
  const tr = s => I18N.tr(s);
  // colour names as the shop wants them shown in the catalogue (Inventory keeps its own names)
  const showColor = c => /^\s*wood\s*2005\s*$/i.test(String(c || '')) ? 'Olive' : c;

  function products(o) {
    const where = ['p.active=1']; const args = [];
    if (o.cats.length) { where.push(`COALESCE(p.category_id,'') IN (${o.cats.map(() => '?').join(',')})`); args.push(...o.cats); }
    if (o.inStock) where.push('p.qty>0');
    const ex = new Set(o.excl || []);
    return DB.all(`SELECT p.*, COALESCE(c.name,'') category FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE ${where.join(' AND ')} ORDER BY category='', category, p.name`, args).filter(r => !ex.has(r.id) && !(typeof ArabicNames !== 'undefined' && ArabicNames.hidden && ArabicNames.hidden(r)))
      .map(r => { if (/^\s*screws/i.test(r.category || '') && /^\s*berghi?e?\b/i.test(r.name || '')) { r._frac = 0.2; r.price = S.r2((+r.price || 0) * 0.2); if (r.wholesale_price) r.wholesale_price = S.r2(+r.wholesale_price * 0.2); }   // screws are priced per 0.2 box
        if (!r.color) { const f = String(r.name || '').match(/\b(pss|sss)\b/i); if (f) { r.color = f[1].toLowerCase() === 'pss' ? 'Shiny stainless' : 'Matt stainless'; r.name = String(r.name).replace(/\s*\b(pss|sss)\b\s*/i, ' ').replace(/\s+/g, ' ').trim(); } }   // pss / sss are finishes: one row, two finishes
        if (!r.name_ar && typeof ArabicNames !== 'undefined') { try { const a = ArabicNames.lookup(r); if (a) r.name_ar = a; } catch (e) {} } return r; });   // known Arabic names show even before sync brings them
  }


  // Products that differ only by colour are shown once, with their colours listed
  // Arabic names show Arabic-Indic digits: 2000 → ٢٠٠٠, 4.5 → ٤٫٥, 3*3 → ٣*٣ (only in the catalogue; the saved name is unchanged)
  const AR_D = n => n.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const AR_U = { mm: 'مم', cm: 'سم', m: 'م', km: 'كم', kg: 'كغ', g: 'غ', l: 'ل', ml: 'مل' };
  const arNum = x => String(x).replace(/ملم/g, 'مم')   // one spelling for millimetres
    .replace(/(^|[^A-Za-z0-9.])(\d+(?:\.\d+)?)\s*(mm|cm|km|kg|ml|m|g|l)(?![A-Za-z0-9])/gi, (m, a, n, u) => a + AR_D(n) + ' ' + AR_U[u.toLowerCase()])   // 10cm → ١٠ سم
    .replace(/(^|[^A-Za-z0-9.])(\d+(?:\.\d+)?)(?![A-Za-z0-9.])/g, (m, a, n) => a + AR_D(n));   // codes like R19 stay as they are
  const reEsc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // other spellings of the same colour used in product names
  const ALIAS = { grey: ['gray', 'gris', 'rmede'], black: ['aswad', 'noir'], white: ['abyad', 'blanc'], silver: ['fodde'], beige: ['beij'], valencia: ['valancia'], 'wood 2005': ['2005'], olive: ['wood 2005', 'wood2005', '2005'], 'shiny stainless': ['pss'], 'matt stainless': ['sss'] };
  function baseName(p) {
    let n = String(p.name || '');
    if (p.color) [p.color, ...(ALIAS[String(p.color).toLowerCase()] || [])].forEach(c => { n = n.replace(new RegExp('(^|[\\s/(\\-])' + reEsc(c) + '(?=$|[\\s/)\\-])', 'gi'), ' '); });
    return n.replace(/[\s\/\-]+$/, '').replace(/\s+/g, ' ').trim();
  }
  const gkey = p => baseName(p).toLowerCase().replace(/[^a-z0-9*.؀-ۿ]+/g, '');
  function groupColors(list) {
    const map = new Map(), out = [];
    list.forEach(p => {
      // colour variants group; products without a colour group only when the owner merged them by Arabic name
      if (!p.color && !(p.name_ar && typeof ArabicNames !== 'undefined' && ArabicNames.merged && ArabicNames.merged(p.name_ar))) { out.push(p); return; }
      const k = [p.category || '', p.name_ar ? 'ar:' + String(p.name_ar).replace(/\s+/g, '') : gkey(p), S.dims(p) || '', p.brand || '', p.unit || ''].join('|');
      const g = map.get(k);
      if (g) g.variants.push(p); else { const first = Object.assign({}, p, { variants: [p], name: baseName(p) || p.name, name_ar: p.name_ar ? baseName({ name: p.name_ar, color: p.color }) : p.name_ar }); map.set(k, first); out.push(first); }
    });
    out.forEach(p => { if (p.variants) { if (p.variants.length < 2) { const v = p.variants[0]; Object.keys(p).forEach(k => delete p[k]); Object.assign(p, v); } else { const nc = p.variants.filter(v => !v.color); if (nc.length) { const ns = p.variants.map(v => String(v.name)); let i = 0; while (ns.every(n => n[i] === ns[0][i]) && i < ns[0].length) i++; if (nc.length === p.variants.length) p._pre = ns[0].slice(0, i).replace(/[\s\/\-]+$/, '') || p.name; nc.forEach(v => { v._lab = String(v.name).slice(i).replace(/^[\s\/\-]+|[\s\/\-]+$/g, '') || v.sku; }); }
        const im = p.variants.find(v => v.image); if (im) p.image = im.image; const cnt = {}; p.variants.forEach(v => { const b = baseName(v) || v.name; cnt[b] = (cnt[b] || 0) + 1; }); p.name = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0]; if (p._pre) p.name = p._pre; p.qty = p.variants.reduce((a, v) => a + (v.qty || 0), 0); } } });
    return out;
  }
  const unitOf = p => p._frac ? `${p._frac} ${tr('box')}` : tr(p.unit || 'pcs');
  const idsOf = p => (p.variants || [p]).map(v => v.id).join(',');
  const tools = (o, p) => o.preview ? `<span class="tools" data-ids="${idsOf(p)}"><button type="button" data-act="edit" title="${esc(tr('Edit'))}">✎</button><button type="button" data-act="del" title="${esc(tr('Remove from catalog'))}">✕</button></span>` : '';
  const countOf = p => p.variants ? p.variants.length : 1;
  function colorChips(p) { return p.variants ? p.variants.map(v => `<span>${swatch(showColor(v.color))}${esc(showColor(v.color) || v._lab || '')}</span>`).join('') : ''; }
  function priceOf(p, key) { const v = (p.variants || [p]).map(x => +x[key] || 0).filter(x => x > 0); if (!v.length) return 0; const a = Math.min(...v), b = Math.max(...v); return a === b ? UI.money(a) : `${UI.money(a)}–${UI.money(b)}`; }
  const codeOf = p => p.variants ? `${esc(p.variants[0].sku || '')}<small> +${p.variants.length - 1}</small>` : esc(p.sku || '');

  function card(p, o, ar) {
    const n1 = p.name_ar ? arNum(p.name_ar) : p.name, n2 = p.name_ar ? p.name : '';
    const facts = [p.variants ? colorChips(p) : (p.color ? `${swatch(showColor(p.color))}${esc(showColor(p.color))}` : ''), S.dims(p) ? esc(S.dims(p)) : '', p.brand ? esc(p.brand) : '', p.weight && !p.variants ? esc(p.weight) + ' kg' : ''].filter(Boolean);
    let attrs = {}; try { attrs = JSON.parse(p.attrs || '{}'); } catch (_) { }
    S.customFields().forEach(f => { if (attrs[f.key] != null && attrs[f.key] !== '') facts.push(`${esc(f.label)}: ${esc(attrs[f.key])}`); });
    const price = [];
    if ((o.price === 'retail' || o.price === 'both') && priceOf(p, 'price')) price.push(`<b>${priceOf(p, 'price')}</b><small>/ ${esc(unitOf(p))}</small>`);
    if ((o.price === 'wholesale' || o.price === 'both') && priceOf(p, 'wholesale_price')) price.push(`<span class="ws">${o.price === 'both' ? `<em>Wholesale</em> ` : ''}${priceOf(p, 'wholesale_price')}</span>`);
    return `<div class="card"><div class="ph">${p.image ? `<img src="${esc(UI.imgSrc(p.image))}" alt="">` : `<img class="ghost" src="${BRAND.mark}" alt="">`}
      ${o.stockBadge ? (p.qty > 0 ? '<span class="tag ok">In stock</span>' : '<span class="tag">On order</span>') : ''}</div>
      <div class="cb"><div class="code">${codeOf(p)}</div><div class="nm"><div class="n1${p.name_ar ? ' ar' : ''}" dir="auto">${esc(n1)}</div>${n2 ? `<div class="n2" dir="auto">${esc(n2)}</div>` : ''}</div>
      <div class="facts">${facts.map(f => f.startsWith('<span>') ? f : `<span>${f}</span>`).join('')}</div>
      ${price.length ? `<div class="price">${price.join('')}</div>` : ''}</div>${tools(o, p)}</div>`;
  }

  // One line of the price list
  function row(p, o, ar) {
    const n1 = p.name_ar ? arNum(p.name_ar) : p.name, n2 = p.name_ar ? p.name : '';
    const facts = [p.variants ? colorChips(p) : (p.color ? `${swatch(showColor(p.color))}${esc(showColor(p.color))}` : ''), S.dims(p) ? esc(S.dims(p)) : '', p.brand ? esc(p.brand) : ''].filter(Boolean);
    const pr = [];
    if ((o.price === 'retail' || o.price === 'both')) pr.push(`<td class="lp">${priceOf(p, 'price') || '—'}</td>`);
    if ((o.price === 'wholesale' || o.price === 'both')) pr.push(`<td class="lp ws">${priceOf(p, 'wholesale_price') || '—'}</td>`);
    return `<tr><td class="lt">${p.image ? `<img src="${esc(UI.imgSrc(p.image))}" alt="">` : ''}</td><td class="lc">${codeOf(p)}</td>
      <td class="ln"><b>${esc(n1)}</b>${tools(o, p)}${n2 ? `<small dir="auto">${esc(n2)}</small>` : ''}</td><td class="lf">${facts.map(f => f.startsWith('<span>') ? f : `<span>${f}</span>`).join('')}</td>
      <td class="lu">${esc(unitOf(p))}</td>${pr.join('')}${o.stockBadge ? `<td class="ls">${p.qty > 0 ? `<i class="ok">${tr('In stock')}</i>` : `<i>${tr('On order')}</i>`}</td>` : ''}</tr>`;
  }
  const rowH = p => { const n = p.variants ? p.variants.length : 0; return Math.max(n > 6 ? 19 : n > 3 ? 15 : 10, p.name_ar ? 13 : 0); };
  function listPages(groups, o, ar, startPage, chrome) {
    // Page budget in mm: rows are 10mm, a category heading 11mm, the column titles 8mm
    const BUDGET = 242, ROW = 10, HEAD = 11, TH = 8;
    const pages = []; const toc = []; let cur = null, used = 0, pageNo = startPage;
    const thead = `<thead><tr><th></th><th>${tr('Code')}</th><th>${tr('Product')}</th><th>${tr('Details')}</th><th>${tr('Unit')}</th>${o.price === 'retail' || o.price === 'both' ? `<th class="lp">${tr(o.price === 'both' ? 'Retail' : 'Price')}</th>` : ''}${o.price === 'wholesale' || o.price === 'both' ? `<th class="lp">${tr('Wholesale')}</th>` : ''}${o.stockBadge ? '<th></th>' : ''}</tr></thead>`;
    const cols = 5 + (o.price === 'both' ? 2 : o.price === 'none' ? 0 : 1) + (o.stockBadge ? 1 : 0);
    const newPage = gname => { cur = { rows: [], g: gname }; pages.push(cur); pageNo++; used = TH; };
    groups.forEach((g, gi) => {
      g.items.forEach((p, i) => {
        const RH = rowH(p), need = (i === 0 ? HEAD : 0) + RH;
        if (!cur || used + need > BUDGET || (i === 0 && used + HEAD + ROW * 2 > BUDGET && g.items.length > 1)) { newPage(g.name); if (i > 0) { cur.rows.push(`<tr class="lh"><td colspan="${cols}"><span class="num">${String(gi + 1).padStart(2, '0')}</span>${esc(g.name)} <small>${tr('continued')}</small></td></tr>`); used += HEAD; } }
        if (i === 0) { toc.push({ name: g.name, count: g.count, page: pageNo, n: gi + 1 }); cur.rows.push(`<tr class="lh"><td colspan="${cols}"><span class="num">${String(gi + 1).padStart(2, '0')}</span>${esc(g.name)} <small>${g.items.length} ${tr('products')}</small></td></tr>`); used += HEAD; cur.g = cur.g || g.name; }
        cur.rows.push(row(p, o, ar)); used += RH;
      });
    });
    return { toc, pages: pages.map((pg, i) => `<section class="page inner"><header><img src="${chrome.logoH}" alt=""><div class="crumb">${tr('Price list')}</div></header>
      <table class="pl">${thead}<tbody>${pg.rows.join('')}</tbody></table>
      <footer><span>${chrome.st('store_name')} · <bdi dir="ltr">${chrome.st('store_phone')}</bdi></span><span>${tr('Catalog')} ${chrome.year}</span><span class="pg">${startPage + i + 1}</span></footer></section>`) };
  }

  function build(o) {
    const ar = I18N.lang === 'ar';
    const all = products(o); const list = groupColors(all);
    const per = o.size === 'large' ? 6 : 10;
    const groups = []; list.forEach(p => { const g = groups[groups.length - 1]; const name = p.category || tr('Other products'); if (g && g.name === name) { g.items.push(p); g.count += countOf(p); } else groups.push({ name, items: [p], count: countOf(p) }); });
    const st = k => esc(S.setting(k)); const year = new Date().getFullYear();
    const logoW = S.setting('logo') || BRAND.stackedWhite, logoH = S.setting('logo') || BRAND.horizontal;
    let pages = []; let pageNo = 1 + (o.contents ? 1 : 0);
    let toc = [];
    if (o.size === 'list') { const r = listPages(groups, o, ar, pageNo, { logoH, st, year }); pages = r.pages; toc = r.toc; }
    else groups.forEach((g, gi) => {
      for (let i = 0; i < g.items.length; i += per) {
        pageNo++;
        if (i === 0) toc.push({ name: g.name, count: g.count, page: pageNo, n: gi + 1 });
        const first = i === 0;
        pages.push(`<section class="page inner"><header><img src="${logoH}" alt=""><div class="crumb"><span class="num">${String(gi + 1).padStart(2, '0')}</span>${esc(g.name)}</div></header>
          <div class="grid rows ${o.size === 'large' ? 'rl' : ''}">${g.items.slice(i, i + per).map(p => card(p, o, ar)).join('')}</div>
          <footer><span>${st('store_name')} · <bdi dir="ltr">${st('store_phone')}</bdi></span><span>${tr('Catalog')} ${year}</span><span class="pg">${pageNo}</span></footer></section>`);
      }
    });
    const cover = `<section class="page cover"><div class="bricks"></div><div class="cv-top"><span>${tr('Product Catalog')}</span><span>${year}</span></div>
      <div class="cv-mid"><img src="${logoH}" alt=""><div class="cv-line"></div><h1>${esc(o.title || tr('Product Catalog'))}</h1><p>${st('store_tagline')}</p></div>
      <div class="cv-bot"><div><b>${all.length}</b> ${tr('products')}</div><div><b>${groups.length}</b> ${tr('categories')}</div><div class="cv-ct"><bdi dir="ltr">${st('store_phone')}</bdi><br>${st('store_address')}</div></div></section>`;
    const contents = o.contents ? `<section class="page inner"><header><img src="${logoH}" alt=""><div class="crumb">${tr('Contents')}</div></header>
      <div class="toc-h"><h2>${tr('Contents')}</h2><p>${esc(o.title || tr('Product Catalog'))} · ${year}</p></div>
      <ol class="toc">${toc.map(t => `<li><span class="tn">${String(t.n).padStart(2, '0')}</span><span class="tt">${esc(t.name)}<small>${t.count} ${tr('products')}</small></span><span class="dots"></span><span class="tp">${t.page}</span></li>`).join('')}</ol>
      <footer><span>${st('store_name')} · <bdi dir="ltr">${st('store_phone')}</bdi></span><span>${tr('Catalog')} ${year}</span><span class="pg">2</span></footer></section>` : '';
    const back = `<section class="page back"><div class="bricks"></div><div class="bk"><img src="${logoH}" alt=""><h2>${tr('Visit us or get in touch')}</h2>
      <div class="bk-rows"><div><small>${tr('Phone / WhatsApp')}</small><b dir="ltr"><bdi dir="ltr">${st('store_phone')}</bdi></b></div><div><small>${tr('Address')}</small><b>${st('store_address')}</b></div></div>
      <p class="fine">${o.price !== 'none' ? tr('Prices in USD, subject to change without notice.') + ' ' : ''}${tr('Colours may vary slightly from the photos.')} ${tr('Issued on')} ${UI.fdate(S.today())}.</p></div></section>`;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(o.title || 'Catalog')}</title><style>${CSS}</style></head><body${o.photos ? '' : ' class="nophoto"'}>${cover}${contents}${pages.join('')}${back}</body></html>`;
    return { html: I18N.translateHtml(html), count: all.length, pages: pages.length + 2 + (o.contents ? 1 : 0) };
  }

  const CSS = `@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:"Segoe UI",Inter,"Noto Sans Arabic",Tahoma,Arial,sans-serif;color:#252525;background:#888}
  .page{width:210mm;height:297mm;position:relative;overflow:hidden;background:#fff;page-break-after:always;break-after:page;margin:0 auto}
  @media screen{.page{margin:0 auto 14px;box-shadow:0 4px 18px rgba(0,0,0,.25)}body{padding:14px 0}}
  .cover,.back{background:#1F1F1F;color:#fff}
  .bricks{position:absolute;inset:0;background:radial-gradient(ellipse 90% 60% at 50% 42%,rgba(49,169,220,.16),transparent 70%),
     repeating-linear-gradient(135deg,rgba(255,255,255,.025) 0 2px,transparent 2px 22px)}
  .cover:after{content:"";position:absolute;left:0;right:0;bottom:0;height:9mm;background:linear-gradient(90deg,#1679B4,#31A9DC)}
  .cv-top{position:absolute;top:16mm;left:18mm;right:18mm;display:flex;justify-content:space-between;font-size:10pt;letter-spacing:.25em;text-transform:uppercase;color:#9AA3AB}
  .cv-mid{position:absolute;top:70mm;left:0;right:0;text-align:center}
  .cv-mid img{height:62mm;max-width:150mm;object-fit:contain}
  .cv-line{width:28mm;height:3px;background:#31A9DC;margin:12mm auto 9mm}
  .cv-mid h1{font-size:34pt;font-weight:300;letter-spacing:.02em}
  .cv-mid p{margin-top:4mm;color:#C9CDD2;font-size:12pt}
  .cv-bot{position:absolute;left:18mm;right:18mm;bottom:22mm;display:flex;gap:14mm;align-items:flex-end;font-size:10pt;color:#C9CDD2}
  .cv-bot b{display:block;font-size:22pt;color:#fff;font-weight:600}
  .cv-ct{margin-inline-start:auto;text-align:end;line-height:1.6}
  header{height:20mm;margin:0 14mm;display:flex;align-items:center;justify-content:space-between;border-bottom:1.5px solid #E3E7EB}
  header img{height:9mm}
  .crumb{font-size:9pt;letter-spacing:.12em;text-transform:uppercase;color:#6B7580;display:flex;gap:3mm;align-items:center}
  .crumb .num{color:#fff;background:#1679B4;border-radius:2px;padding:1px 5px;letter-spacing:0;font-weight:700}
  footer{position:absolute;left:14mm;right:14mm;bottom:8mm;display:flex;justify-content:space-between;align-items:center;font-size:8pt;color:#8A9097;border-top:1px solid #E3E7EB;padding-top:3mm}
  footer .pg{background:#252525;color:#fff;min-width:7mm;height:7mm;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700}
  .sect{margin:7mm 14mm 5mm;display:flex;align-items:center;gap:5mm;background:linear-gradient(90deg,#1F1F1F,#2C2C2C);color:#fff;border-radius:3mm;padding:5mm 7mm;position:relative;overflow:hidden}
  .sect:after{content:"";position:absolute;inset-inline-end:0;top:0;bottom:0;width:30mm;background:linear-gradient(90deg,transparent,#31A9DC55)}
  .sect .big{font-size:26pt;font-weight:800;color:#31A9DC;line-height:1}
  .sect h2{font-size:17pt;font-weight:600}.sect p{font-size:9pt;color:#C9CDD2;margin-top:1mm}
  .grid{display:grid;gap:4mm;margin:6mm 14mm 0}
  .g3{grid-template-columns:repeat(3,1fr);grid-auto-rows:79mm}.g3.short{grid-auto-rows:72mm;margin-top:0}
  .g2{grid-template-columns:repeat(2,1fr);grid-auto-rows:118mm}.g2.short{grid-auto-rows:107mm;margin-top:0}
  .card{border:1px solid #E3E7EB;border-radius:3mm;overflow:hidden;display:flex;flex-direction:column;break-inside:avoid;background:#fff}
  .ph{flex:1 1 auto;min-height:0;background:radial-gradient(circle at 50% 40%,#fff,#EEF2F5);position:relative;display:flex;align-items:center;justify-content:center;padding:3mm}
  .ph img{max-width:100%;max-height:100%;object-fit:contain}
  .ph img.ghost{width:40%;opacity:.12;filter:grayscale(1)}
  .tag{position:absolute;top:2.5mm;inset-inline-start:2.5mm;font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.06em;background:#8A9097;color:#fff;border-radius:2px;padding:1px 4px}
  .tag.ok{background:#1679B4}
  .cb{padding:2.6mm 3mm 3mm;border-top:3px solid #31A9DC;flex:0 0 auto}
  .code{font-size:7pt;color:#1679B4;font-weight:700;letter-spacing:.08em}
  .n1{font-size:9.5pt;font-weight:600;line-height:1.25;margin-top:.6mm;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .g2 .n1{font-size:12pt}
  .n2{font-size:8pt;color:#6B7580;margin-top:.4mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .facts{display:flex;flex-wrap:wrap;gap:1mm;margin-top:1.6mm}
  .facts span{font-size:6.8pt;background:#F1F4F6;color:#3A4148;border-radius:2px;padding:.4mm 1.4mm;display:inline-flex;align-items:center;gap:1mm}
  .sw{width:2.4mm;height:2.4mm;border-radius:50%;border:1px solid #0002;display:inline-block}
  .price{margin-top:2mm;display:flex;align-items:baseline;gap:2mm;flex-wrap:wrap}
  .price b{font-size:12pt;color:#252525}.g2 .price b{font-size:15pt}.price small{font-size:7pt;color:#8A9097}
  .price .ws{font-size:8pt;color:#1679B4;font-weight:600}.price em{font-style:normal;color:#8A9097;font-weight:400}
  .toc-h{margin:14mm 14mm 8mm}.toc-h h2{font-size:28pt;font-weight:300}.toc-h p{color:#8A9097;margin-top:2mm}
  .toc{list-style:none;margin:0 14mm}
  .toc li{display:flex;align-items:center;gap:4mm;padding:3.4mm 0;border-bottom:1px solid #EEF1F3}
  .tn{font-weight:800;color:#31A9DC;font-size:13pt;width:10mm}
  .tt{font-size:12pt;font-weight:600;display:flex;flex-direction:column}.tt small{font-size:8pt;color:#8A9097;font-weight:400}
  .dots{flex:1;border-bottom:1.5px dotted #C9CDD2;transform:translateY(-1.5mm)}
  .tp{font-weight:700;font-size:12pt}
  .bk{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 25mm}
  .bk img{height:46mm;margin-bottom:12mm}.bk h2{font-weight:300;font-size:20pt;margin-bottom:10mm}
  .bk-rows{display:flex;gap:16mm;margin-bottom:16mm}.bk-rows small{display:block;color:#31A9DC;font-size:8pt;letter-spacing:.15em;text-transform:uppercase;margin-bottom:2mm}
  .bk-rows b{font-size:13pt;font-weight:600}
  .fine{font-size:8pt;color:#8A9097;max-width:130mm;line-height:1.6}
  [dir=rtl] .sect{background:linear-gradient(270deg,#1F1F1F,#2C2C2C)}
  .pl{width:calc(100% - 28mm);margin:5mm 14mm 0;border-collapse:collapse;font-size:8.5pt}
  .pl thead th{height:8mm;font-size:7pt;letter-spacing:.08em;text-transform:uppercase;color:#6B7580;font-weight:600;text-align:start;border-bottom:1.5px solid #252525;padding:0 1.5mm}
  .pl td{height:10mm;line-height:1.25;padding:0 1.5mm;border-bottom:1px solid #EEF1F3;vertical-align:middle}
  .pl tr:nth-child(even) td{background:#FAFBFC}
  .pl .lh td{height:11mm;background:#fff!important;border-bottom:2px solid #31A9DC;font-size:11pt;font-weight:700;vertical-align:bottom;padding-bottom:1.6mm}
  .pl .lh .num{display:inline-block;background:#1679B4;color:#fff;border-radius:2px;padding:0 1.6mm;margin-inline-end:2.5mm;font-size:9pt}
  .pl .lh small{font-weight:400;color:#8A9097;font-size:8pt;margin-inline-start:2mm}
  .lt{width:10mm}.lt img{width:8mm;height:8mm;object-fit:contain;display:block}
  .lc{width:20mm;font-size:7pt;color:#1679B4;font-weight:700;letter-spacing:.04em;white-space:nowrap}
  .ln b{font-weight:600;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:70mm}.ln small{display:block;font-size:7pt;color:#6B7580;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:70mm}
  .lf span{display:inline-flex;align-items:center;gap:1mm;font-size:6.8pt;background:#F1F4F6;border-radius:2px;padding:.3mm 1.3mm;margin-inline-end:1mm;white-space:nowrap}
  .lu{width:12mm;font-size:7.5pt;color:#6B7580}
  .lp{width:20mm;text-align:end!important;font-weight:700;white-space:nowrap;font-size:9.5pt}.lp.ws{color:#1679B4;font-size:8.5pt}
  .ls{width:16mm;text-align:end}.ls i{font-style:normal;font-size:6.5pt;font-weight:700;text-transform:uppercase;color:#8A9097}.ls i.ok{color:#1679B4}
  .cover,.back{background:#fff;color:#1b1f23}
  .bricks{display:none}
  .cover:after{height:3mm;background:#1679B4}
  .cv-top{left:22mm;right:22mm;color:#8A9097;border-bottom:1px solid #E3E7EB;padding-bottom:4mm}
  .cv-mid{text-align:start;left:22mm;right:22mm;top:78mm}
  .cv-mid img{height:auto;width:auto;max-height:26mm;max-width:105mm;object-fit:contain;object-position:left;display:block}
  .cv-line{margin:16mm 0 10mm;width:16mm;height:2px;background:#1b1f23}
  .cv-mid h1{font-size:46pt;font-weight:200;letter-spacing:-.01em}.cv-mid p{color:#6B7580}
  .cv-bot{left:22mm;right:22mm;color:#6B7580}.cv-bot b{color:#1b1f23;font-weight:300;font-size:26pt}
  [dir=rtl] .cv-mid img{object-position:right}
  .bk img{height:auto;max-height:24mm;max-width:100mm}.bk h2{color:#1b1f23}.fine{color:#8A9097}.bk-rows b{color:#1b1f23}
  header{border-bottom:1px solid #1b1f23}
  footer .pg{background:none;color:#1b1f23;border:1px solid #1b1f23}
  .grid.rows{grid-template-columns:1fr;grid-auto-rows:24mm;gap:0;margin:5mm 14mm 0}
  .rows .card{flex-direction:row;align-items:center;border:none;border-bottom:1px solid #E3E7EB;border-radius:0;background:none;overflow:visible}
  .rows .ph{flex:0 0 20mm;width:20mm;height:20mm;border-radius:1.5mm;background:#F5F7F9;padding:1.5mm}
  .rows .tag{display:none}
  .rows .cb{border:none;flex:1;min-width:0;padding:0 0 0 5mm;display:flex;flex-direction:row;align-items:center;gap:6mm}
  [dir=rtl] .rows .cb{padding:0 5mm 0 0}
  .rows .cb .code{flex:0 0 22mm}.rows .code small{color:#8A9097;font-weight:400}
  .rows .cb .nm{flex:1;min-width:0}.rows .nm{text-align:left}[dir=rtl] .rows .nm{text-align:right}.rows .n1.ar{font-size:11.5pt;font-weight:700}.rows .n2{color:#6B7580}.rows .cb .n1{-webkit-line-clamp:2;margin:0;font-size:9.5pt}.rows .cb .n2{display:block;margin-top:.6mm;font-size:8pt}.rows .cb .facts:empty{display:none}
  .rows .cb .facts{margin:0;flex:0 0 52mm;gap:1mm}
  .rows .cb .price{margin:0;flex:0 0 34mm;flex-direction:column;align-items:flex-end;gap:0}.rows .price b{font-size:11pt;font-weight:600}
  [dir=rtl] .rows .cb .price{align-items:flex-start}
  .card{position:relative}.tools{display:flex;gap:1.5mm;position:absolute;top:1mm;inset-inline-end:0}
  .tools button{border:1px solid #cfd6dc;background:#fff;color:#444;border-radius:3px;width:6.5mm;height:6.5mm;font-size:9pt;line-height:1;cursor:pointer;opacity:0}
  .card:hover .tools button,tr:hover .tools button{opacity:1}.tools button:hover{background:#1679B4;color:#fff}
  .ln .tools{position:static;display:inline-flex;margin-inline-start:3mm;vertical-align:middle}
  @media (hover:none){.tools button{opacity:.75}}
  @media print{.tools{display:none!important}}
  .nophoto .ph{display:none!important}.nophoto .rl .cb{padding-inline-start:0}
  .grid.rows{grid-template-columns:minmax(0,1fr)}.grid.rows.rl{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.rows .card,.grid.rows .cb,.grid.rows .cb>*,.grid.rows .nm{min-width:0}.grid.rows .n1,.grid.rows .n2,.grid.rows .facts{overflow-wrap:anywhere}.grid.rows .price{flex-shrink:0}
  .grid.rows.rl{grid-template-columns:repeat(2,1fr);grid-auto-rows:78mm;gap:3mm 7mm}.rl .card{align-items:flex-start}.rl .cb{flex-direction:column;align-items:stretch;gap:0;padding:0 0 0 4mm;justify-content:center}.rl .cb .code,.rl .cb .facts,.rl .cb .price{flex:0 0 auto}.rl .cb .price{align-items:flex-start;margin-top:2mm}.rl .cb .facts{margin-top:1.6mm}.rl .cb .n1{-webkit-line-clamp:2;flex:0 0 auto}.rl .tag{display:block}.rl .ph{flex:0 0 52mm;width:52mm;height:52mm;padding:4mm}
  .rl .n1{font-size:12pt}.rl .price b{font-size:15pt}
  .grid.rows.rl{grid-template-columns:repeat(2,minmax(0,1fr))}
`;

  // Quick editor for one catalog row: Arabic name and colours.
  // ✕ hides a colour from this catalogue only; "+ Add colour" creates that colour as a product (0 in stock) so it groups into the row.
  function editRows(ids, done, hide) {
    const rows = ids.map(id => DB.one('SELECT * FROM products WHERE id=?', [id])).filter(Boolean);
    if (!rows.length) return;
    const ar0 = (rows.find(r => r.name_ar) || {}).name_ar || '';
    const line = r => `<div class="crow" style="display:flex;gap:8px;align-items:center;margin-top:6px"><small class="muted" style="width:76px">${esc(r.sku || '')}</small><input class="input" data-col="${esc(r.id)}" value="${esc(r.color || '')}" placeholder="${esc(tr('Colour'))}" style="flex:1"><button type="button" class="btn ghost sm" data-hide="${esc(r.id)}" title="${esc(tr('Remove this colour from the catalogue'))}">✕</button></div>`;
    UI.modal({ title: tr('Edit catalog row'), body: `<div class="grid" style="gap:12px"><div class="muted small">${esc(rows[0].name)}</div>
      <label class="field"><span>${esc(tr('Arabic name'))}</span><input class="input" name="name_ar" dir="rtl" value="${esc(ar0)}"></label>
      <div class="field"><span>${esc(tr('Colours'))}</span><div id="crows">${rows.map(line).join('')}</div>
        <div id="newc"></div>
        <button type="button" class="btn sm" id="addc" style="margin-top:8px">+ ${esc(tr('Add colour'))}</button></div>
      <div class="muted small">${esc(tr('✕ removes a colour from this catalogue only. It stays in Inventory.'))}<br>${esc(tr('A new colour is added to Inventory as a product with 0 in stock, same price, so you can restock and sell it later.'))}</div><div class="err-msg"></div></div>`,
      onMount: ov => {
        ov._hide = new Set();
        ov.querySelector('#addc').onclick = () => { const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:8px;align-items:center;margin-top:6px'; d.innerHTML = `<small style="width:76px;color:var(--brand,#0B6FB8)">${esc(tr('New'))}</small><input class="input" data-new="1" placeholder="${esc(tr('e.g. Gold'))}" style="flex:1"><button type="button" class="btn ghost sm" data-drop="1">✕</button>`; ov.querySelector('#newc').appendChild(d); d.querySelector('input').focus(); };
        ov.addEventListener('click', e => {
          const h = e.target.closest('[data-hide]'), dr = e.target.closest('[data-drop]');
          if (dr) dr.parentElement.remove();
          if (h) { const id = h.dataset.hide, row = h.closest('.crow'); const on = !ov._hide.has(id); on ? ov._hide.add(id) : ov._hide.delete(id); row.style.opacity = on ? .4 : 1; row.querySelector('input').style.textDecoration = on ? 'line-through' : ''; h.textContent = on ? '↺' : '✕'; h.title = on ? tr('Keep this colour') : tr('Remove this colour from the catalogue'); }
        });
      },
      actions: [{ label: tr('Cancel'), onClick: () => { } }, { label: tr('Save'), cls: 'primary', onClick: ov => {
        const ar = ov.querySelector('[name=name_ar]').value.trim();
        const adds = [...ov.querySelectorAll('[data-new]')].map(i => i.value.trim()).filter(Boolean);
        const have = rows.map(r => (r.color || '').trim().toLowerCase());
        const dup = adds.find((c, i) => have.includes(c.toLowerCase()) || adds.findIndex(x => x.toLowerCase() === c.toLowerCase()) !== i);
        if (dup) throw new Error(tr('This colour is already in the row:') + ' ' + dup);
        if (rows.length && ov._hide.size >= rows.length && !adds.length) throw new Error(tr('To remove the whole row, use ✕ on the catalogue page.'));
        rows.forEach(r => { const c = ov.querySelector(`[data-col="${r.id}"]`).value.trim(); DB.update('products', r.id, { name_ar: ar, color: c }); });
        const base = rows[0];
        adds.forEach(c => {
          let n = DB.val('SELECT COUNT(*) FROM products') + 1, sku; do { sku = 'HM-' + String(n++).padStart(4, '0'); } while (DB.one('SELECT id FROM products WHERE sku=?', [sku]));
          const oc = (base.color || '').trim();
          const re = oc ? new RegExp('(^|[^A-Za-z0-9])' + reEsc(oc) + '(?=$|[^A-Za-z0-9])', 'i') : null;
          const name = re && re.test(base.name) ? base.name.replace(re, (m, p1) => p1 + (oc === oc.toUpperCase() || /[A-Z]{2}/.test(base.name) ? c.toUpperCase() : c)) : base.name;
          const p = { ...base }; delete p.id; delete p.created_at; delete p.updated_at;
          Object.assign(p, { sku, name, color: c, qty: 0, barcode: null, image: null, name_ar: ar });
          DB.insert('products', p);
        });
        if (adds.length) S.audit('catalog.add_colour', base.name + ': ' + adds.join(', '));
        if (hide && ov._hide.size) hide([...ov._hide]);
        UI.toast(tr('Saved'), 'ok'); done();
      } }] });
  }

  function open() {
    const cats = DB.all(`SELECT COALESCE(c.id,'') id, COALESCE(c.name,'') name, COUNT(*) n FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.active=1 GROUP BY c.id ORDER BY c.name IS NULL, c.name`);
    const canW = S.can('costs');
    UI.modal({ title: 'Product catalog', wide: true, body: `<div class="cat-wrap"><div class="cat-opts grid" style="gap:12px">
        <label class="field"><span>Title on the cover</span><input class="input" name="title" value="${esc(tr('Product Catalog'))}"></label>
        <label class="field"><span>Prices</span><select class="input" name="price"><option value="retail">Retail price</option>${canW ? '<option value="wholesale">Wholesale price</option><option value="both">Retail and wholesale</option>' : ''}<option value="none">No prices</option></select></label>
        <label class="field"><span>Layout</span><select class="input" name="size"><option value="normal">10 products per page</option><option value="large">6 large products per page</option><option value="list">Price list (about 24 per page)</option></select></label>
        <label class="chk"><input type="checkbox" name="inStock"> <span>Only products in stock</span></label>
        <label class="chk"><input type="checkbox" name="stockBadge"> <span>Show “In stock” label</span></label>
        <label class="chk"><input type="checkbox" name="contents" checked> <span>Contents page</span></label>
        <label class="chk"><input type="checkbox" name="photos"> <span>${esc(tr('Show product photos'))}</span></label>
        <div class="field"><span>Categories <a href="#" id="allc" style="font-weight:400">all</a> · <a href="#" id="nonec" style="font-weight:400">none</a></span>
          <div class="cat-list">${cats.map(c => `<label class="chk"><input type="checkbox" data-c="${esc(c.id)}" checked> <span>${esc(c.name || tr('Other products'))}</span> <small class="muted">${c.n}</small></label>`).join('')}</div></div>
        <div class="muted" id="cinfo" style="font-size:12px"></div><div class="err-msg"></div>
      </div><iframe id="cprev" title="Catalog preview" style="width:100%;height:68vh;border:1px solid var(--border);border-radius:8px;background:#888"></iframe></div>`,
      onMount: ov => {
        // the last catalogue settings and the rows removed with ✕ are kept for next time
        let saved = {}; try { saved = JSON.parse(S.setting('catalog_prefs') || '{}') || {}; } catch (e) { saved = {}; }
        ov._excl = new Set(saved.excl || []); ov.querySelector('.modal').style.width = 'min(1180px, 96vw)';
        ['title', 'price', 'size'].forEach(k => { const i = ov.querySelector(`[name=${k}]`); if (i && saved[k] != null && (k !== 'price' || [...i.options].some(o => o.value === saved[k]))) i.value = saved[k]; });
        ['inStock', 'stockBadge', 'contents', 'photos'].forEach(k => { const i = ov.querySelector(`[name=${k}]`); if (i && saved[k] != null) i.checked = !!saved[k] && saved[k] !== 'false'; });
        if (Array.isArray(saved.cats)) { const on = new Set(saved.cats), known = new Set(saved.allCats || []); ov.querySelectorAll('[data-c]').forEach(x => { if (known.has(x.dataset.c)) x.checked = on.has(x.dataset.c); }); }
        const keep = o => { try { S.setSetting('catalog_prefs', JSON.stringify({ title: o.title, price: o.price, size: o.size, inStock: !!o.inStock, stockBadge: !!o.stockBadge, contents: !!o.contents, photos: !!o.photos, cats: o.cats, allCats: [...ov.querySelectorAll('[data-c]')].map(x => x.dataset.c), excl: [...ov._excl] })); } catch (e) { console.warn(e); } };
        const opts = () => { const d = UI.formData(ov); d.cats = [...ov.querySelectorAll('[data-c]')].filter(x => x.checked).map(x => x.dataset.c); d.excl = [...ov._excl]; return d; };
        let timer; const render = () => { clearTimeout(timer); timer = setTimeout(() => { const o = opts(); keep(o); if (!o.cats.length) { ov.querySelector('#cinfo').textContent = tr('Choose at least one category.'); return; } o.preview = true; const r = build(o); const fr = ov.querySelector('#cprev'); const z = Math.min(1, (fr.clientWidth - 24) / 794); fr.srcdoc = z < 0.98 ? r.html.replace('</head>', `<style>body{zoom:${z.toFixed(3)}}</style></head>`) : r.html; ov.querySelector('#cinfo').innerHTML = `${r.count} ${esc(tr('products'))} · ${r.pages} ${esc(tr('pages'))}${ov._excl.size ? ` · ${ov._excl.size} ${esc(tr('removed'))} <a href="#" id="rst">${esc(tr('Restore'))}</a>` : ''}`; const rst = ov.querySelector('#rst'); if (rst) rst.onclick = e => { e.preventDefault(); ov._excl.clear(); render(); }; }, 250); };
        ov.querySelector('.cat-opts').addEventListener('input', render); ov.querySelector('.cat-opts').addEventListener('change', render);
        ov.querySelector('#allc').onclick = e => { e.preventDefault(); ov.querySelectorAll('[data-c]').forEach(x => x.checked = true); render(); };
        ov.querySelector('#nonec').onclick = e => { e.preventDefault(); ov.querySelectorAll('[data-c]').forEach(x => x.checked = false); render(); };
        const act = (kind, ids) => {
          if (kind === 'del') { ids.forEach(i => ov._excl.add(i)); render(); }
          else if (S.can('costs')) editRows(ids, render, h => h.forEach(i => ov._excl.add(i)));
          else UI.toast('Ask a manager to edit products', 'err');
        };
        const prev = ov.querySelector('#cprev');
        prev.addEventListener('load', () => {
          try {
            prev.contentDocument.addEventListener('click', ev => {
              const bt = ev.target.closest && ev.target.closest('[data-act]'); if (!bt) return;
              const t = bt.closest('[data-ids]'); if (!t) return;
              act(bt.getAttribute('data-act'), String(t.getAttribute('data-ids')).split(',').filter(Boolean));
            });
          } catch (_) { }
        });
        ov._opts = opts; render();
      },
      actions: [{ label: 'Close', onClick: () => { } }, {
        label: `${UI.icon('wa')} Send on WhatsApp`, cls: 'wa', onClick: ov => {
          const o = ov._opts(); if (!o.cats.length) throw new Error(tr('Choose at least one category.'));
          sendWa(o); return false;
        }
      }, {
        label: `${UI.icon('pdf')} Save catalog PDF`, cls: 'primary', onClick: async ov => {
          const o = ov._opts(); if (!o.cats.length) throw new Error(tr('Choose at least one category.'));
          const r = build(o);
          if (window.desktop) await UI.savePdf(`${S.setting('store_name')} Catalog ${S.today()}`, r.html, { bleed: true, sub: 'Catalogs' });
          else { const w = window.open('', '_blank'); if (w) { w.document.write(r.html); w.document.close(); setTimeout(() => w.print(), 600); } }
          S.audit('catalog.export', `${r.count} products`);
          return false;
        }
      }]
    });
  }
  function sendWa(o) {
    const custs = DB.all("SELECT id, name, phone FROM partners WHERE type='customer' AND active=1 AND COALESCE(phone,'')<>'' ORDER BY name");
    const plat = window.desktop && window.desktop.platform;
    const msg = c => (I18N.lang === 'ar' ? tr('CATALOG_WA') : 'Hello {customer}, here is the {title} from {store}. Send us the codes of the items you need and we will prepare your order.\nPhone / WhatsApp: {phone}').replace('{customer}', c || tr('dear customer')).replace('{title}', o.title || tr('Product Catalog')).replace('{store}', S.setting('store_name')).replace('{phone}', S.setting('store_phone'));
    UI.modal({ title: 'Send catalog on WhatsApp', body: `<div class="grid" style="gap:12px">
      ${custs.length ? `<label class="field"><span>Customer</span><select class="input" name="cust"><option value="">Type a number below</option>${custs.map(c => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.phone)}</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>WhatsApp number</span><input class="input" name="phone" placeholder="70 123 456" dir="ltr"></label>
      <div class="muted" style="margin-top:-6px;font-size:12px" id="norm"></div>
      <label class="field"><span>Message</span><textarea class="input" name="msg" rows="5" style="font-family:inherit">${esc(msg(''))}</textarea></label>
      <div class="muted" style="font-size:12px">${plat === 'web' ? tr('The catalog PDF is prepared, then tap Share, choose WhatsApp and the customer.') : window.desktop && window.desktop.whatsappPdf ? tr('WhatsApp opens with the catalog PDF attached and the message as its caption. Press Send.') : tr('The catalog PDF is saved to “Hammoud Exports › Catalogs” and copied. In the chat press Ctrl+V or drag the file in, then press Send.')}</div>
      <div class="err-msg"></div></div>`,
      onMount: ov => {
        const i = ov.querySelector('[name=phone]'), n = ov.querySelector('#norm'), m = ov.querySelector('[name=msg]'), c = ov.querySelector('[name=cust]');
        const upd = () => n.textContent = i.value ? '→ +' + WA.normalize(i.value) : ''; i.oninput = upd;
        if (c) c.onchange = () => { const x = custs.find(k => k.id === c.value); if (x) { i.value = x.phone; m.value = msg(x.name); } else m.value = msg(''); upd(); };
      },
      actions: [{ label: 'Cancel', onClick: () => { } }, {
        label: `${UI.icon('wa')} Open WhatsApp`, cls: 'primary wa', onClick: async ov => {
          const f = UI.formData(ov); const phone = WA.normalize(f.phone);
          if (phone.length < 9) throw new Error(tr('Enter a valid phone number.'));
          const r = build(o); const name = `${S.setting('store_name')} Catalog ${S.today()}`;
          UI.toast(tr('Preparing PDF…'));
          const file = await UI.savePdf(name, r.html, { auto: true, bleed: true, sub: 'Catalogs' });
          if (window.desktop && window.desktop.whatsappPdf) UI.D(await window.desktop.whatsappPdf(phone, f.msg, file));
          else if (window.desktop) {
            if (file) { try { await window.desktop.clipFile(file); } catch (_) { } }
            UI.D(await window.desktop.whatsapp(phone, f.msg, S.setting('wa_mode')));
            if (file) setTimeout(() => window.desktop.showFile(file), 1200);
            UI.toast(tr('WhatsApp opened. Attach the PDF in the chat (Ctrl+V or drag) and press Send.'), 'ok');
          } else window.open(`https://wa.me/${phone}?text=${encodeURIComponent(f.msg)}`, '_blank', 'noopener');
          S.audit('catalog.whatsapp', `${r.count} products → +${phone}`);
        }
      }]
    });
  }
  return { open, build, baseName };
})();
