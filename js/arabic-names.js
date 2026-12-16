/* Arabic names for products whose Lebanese trade name is clear.
   Runs once on the PC: fills only EMPTY Arabic names (never overwrites what you typed), then syncs to the other devices. */
const ArabicNames = (() => {
  const L = [
    ['BERGHE MASEH 3/16*3/8', 'برغي مسح 3/16*3/8'],
    ['BERGHE TABBE 8*3/4', 'برغي طبة 8*3/4'],
    ['BERGHE TABBE FODDE 5/8*10', 'برغي طبة 5/8*10'],
    ['TEBSHIM RIVET 3*10', 'برشام 4*10'],
    ['TEBSHIM RIVET 3*10 VINGUE KBIRE', 'برشام 4*10'],
    ['TEBSHIM RIVET 4*10', 'برشام 4*10'],
    ['TABET MASKE', 'طبة مسكة'],
    ['TABET SHANGAL', 'طبة شنغل'],
    ['TABBIT MAY', 'طبة مياه'],
    ['KAWETSHOUK MRAD MONKHOL 2000', 'كاوتشوك مرد منخل 2000'],
    ['Dafesh 60 n', 'دفاش 60N'],
    ['Dafesh 80n', 'دفاش 80N'],
    ['ZINED NO9 DAFFESH', 'زناد NO9 دفاش'],
    ['SAKOUTA 7.5 TABESH', 'ساقوطة 7.5 طبش'],
    ['SAKOUTA TABESH 7.5', 'ساقوطة 7.5 طبش'],
    ['GHAL 7.5 / SMILE', 'غال 7.5'],
    ['GHAL 7.5 / TECHNO', 'غال 7.5'],
    ['ASAFINE 6MM 400 PCS', 'اسفين 6مم 400 حبه'],
    ['GHAL ABO SHANAB', 'غال أبو شنب'],
    ['GHAL 2000', 'غال 2000'],
    ['Efel ared', 'قفل أرضي'],
    ['Efel ared 8', 'قفل أرضي'],
    ['Efel tempered janab', 'قفل سيكوريت جانبي'],
    ['RAS TEMPERED GLASS', 'رأس سيكوريت'],
    ['ZINED L TEMPERED GLASS', 'زناد L سيكوريت'],
    ['DOUBLE X TEMPERED GLASS', 'دبل إكس سيكوريت'],
    ['Kaeeb tempered glass', 'كعب زجاج سيكوريت'],
    ['SHAFRAT HARDEN', 'شفرات هاردن'],
    ['VANTOUS HARDEN', 'فانتوز هاردن'],
    ['BERGHI ASKARI 3.9*11', 'برغي عسكري 3.9*11'], ['BERGHE ASFAR 100*5', 'برغي أصفر 100*5'], ['BERGHE ASFAR 50*5', 'برغي أصفر 50*5'], ['BERGHI ASFAR 70*5', 'برغي أصفر 70*5'],
    ['berghe ras rishe 8*1/2', 'برغي رأس ريشة 8*1/2'],
    ['RISHE 4MM', 'ريشة 4 مم'], ['RISHE 5MM', 'ريشة 5 مم'], ['RISHE 6 MM', 'ريشة 6 مم'], ['RISHE 8 MM', 'ريشة 8 مم'], ['RISHE 10 MM', 'ريشة 10 مم'], ['RISHE SDS 6MM', 'ريشة SDS 6 مم'],
    ['DISC STAINLESS', 'قرص ستانلس'], ['DISC STAINLESS DEWALT', 'قرص ستانلس ديوالت'],
    ['RAS SALIB TAWIL', 'رأس صليب طويل'],
    ['T BARRE 96 FODDE', 'تي بار 96 فضي'], ['T BARRE 128 FODDE', 'تي بار 128 فضي'], ['T BARRE 160 FODDE', 'تي بار 160 فضي'], ['T BARRE 192', 'تي بار 192'],
    ['ZEWYE MEKHFIYYA 4*4', 'زاوية مخفية 4*4'], ['ZEWYE MEKHFIYYE 3*3', 'زاوية مخفية 3*3'], ['ZEWYIT DECORE', 'زاوية ديكور'], ['ZEWYIT DARFE 2000 / KBIRE', 'زاوية درفة 2000 كبيرة'],
    ['ZEWYIT CADRE BEB', 'زاوية كادر باب'], ['ZEWYIT CADRE + DARFE ZGHIR', 'زاوية كادر + درفة صغيرة'], ['ZEWYIT DRABZIN ZGHIRE', 'زاوية درابزين صغيرة'], ['ZEWYIT JAROUR', 'زاوية جرور'],
    ['ZEWYIT RAF PLASTIC', 'زاوية رف بلاستيك'], ['ZEWYIT 2009', 'زاوية 2009'],
    ['TELESCOPI 45 CM', 'تلسكوبي 45 سم'], ['TELESCOPI 50 CM', 'تلسكوبي 50 سم'], ['TELESCOPI 60 CM', 'تلسكوبي 60 سم'], ['TELESCOPIC 35 CM', 'تلسكوبي 35 سم'],
    ['sekkit jarour 35cm', 'سكّة جرور 35 سم'], ['sekkit jarour 40 cm', 'سكّة جرور 40 سم'], ['sekkit jarour 50 cm', 'سكّة جرور 50 سم'], ['sekkit jarour 55 cm', 'سكّة جرور 55 سم'],
    ['MFASLE 2000', 'مفصلة 2000'], ['MFASLE KBIRE', 'مفصلة كبيرة'], ['MFASLE ZGHIRE', 'مفصلة صغيرة'], ['MFASLE HYDRAULIC', 'مفصلة هيدروليك'], ['MFASLE JENIH AADE', 'مفصلة جناح عادي'], ['ZENED HYDROLIC', 'زناد هيدروليك'],
    ['DOUVDAA 2000', 'ضفدع 2000'], ['DOUVDAA', 'ضفدع'],
    ['EFEL SHANGAL MEFTEH', 'قفل شنغل مفتاح'], ['KAAB TEMPERED GLASS', 'كعب زجاج سيكوريت'],
    ['FARASHE 450', 'فراشة 450'], ['FARASHE 900', 'فراشة 900'], ['FOLDA WESH WAHAD', 'فولدا وجه واحد'],
    ['KIS ZAWEYA DARFIT DECORE', 'كيس زاوية درفة ديكور'], ['KIS ZAWEYA MONKHOL 2000', 'كيس زاوية منخل 2000'], ['KIS ZAWEYA MONKHOL 7.5', 'كيس زاوية منخل 7.5'], ['KIS ZAWEYA RAF PLASTIK', 'كيس زاوية رف بلاستيك'],
    ['MASKE SHMEL YAMIN', 'مسكة شمال يمين'], ['MASKE SHMEL YAMIN CRYSTAL', 'مسكة شمال يمين كريستال'], ['MASKET 2000', 'مسكة 2000'], ['MASKET MONKHOL', 'مسكة منخل'],
    ['ZINED 2000', 'زناد 2000'],
    ['Maske tempered door 60 / 40', 'مسكة باب سيكوريت 60 / 40'], ['Maske tempered glass 90 / 60', 'مسكة زجاج سيكوريت 90 / 60'],
    ['DOULEB 2000 DOUBLE', 'دولاب 2000 دبل'], ['DOULEB 2000 DOUBLE X8', 'دولاب 2000 دبل × 8'], ['DOULEB 2000 SINGLE X 8', 'دولاب 2000 سنغل × 8'], ['DOULEB 2000 SMALL', 'دولاب 2000 صغير'],
    ['DOULEB CRYSTAL 34MM 10', 'دولاب كريستال 34 مم 10'], ['DOULEB CRYSTAL WASAT 8.5', 'دولاب كريستال وسط 8.5'], ['DOULEB SOMART 10 MM', 'دولاب سمارت 10 مم'],
    ['DOULEB MONKHOL ZGHIR R19', 'دولاب منخل صغير R19'],
    ['MONKHOL FIBER 100 20M', 'منخل فايبر 100 - 20 متر'], ['MONKHOL FIBER 120 20M', 'منخل فايبر 120 - 20 متر'], ['MONKHOL FIBER 150 20M', 'منخل فايبر 150 - 20 متر'],
    ['MONKHOL FIBER 180 20M', 'منخل فايبر 180 - 20 متر'], ['MONKHOL FIBER 80 20M', 'منخل فايبر 80 - 20 متر'], ['MONKHOL FIBER 120', 'منخل فايبر 120'], ['MONKHOL FIBER 150 20', 'منخل فايبر 150 - 20 متر'], ['MONKHOL FIBER 180 20', 'منخل فايبر 180 - 20 متر'], ['MAAJOUNE', 'معجون'],
    ['ZEWYIT MONKHOL 2000', 'زاوية منخل 2000'], ['ZEWYIT MONKHOL 7.5', 'زاوية منخل 7.5'], ['ZEWYIT PREVETTO CADRE / DARFE', 'زاوية بريفيتو كادر / درفة'],
    ['PREVETTO DARFE ZGHIRE', 'بريفيتو درفة صغيرة'], ['TESMIKE CADER PREVETTO', 'تسميك كادر بريفيتو'],
    ['FOAM', 'فوم'], ['DEN BRAVEN', 'دين برافن'], ['MAAJOUNE STERN', 'معجون ستيرن'], ['MAAJOUNE acrylic DEN BRAVEN', 'معجون أكريليك دين برافن'], ['SODAL MAAJOUNE', 'معجون سودال'],
    ['POLY / CHINA', 'بولي صيني'], ['High tac china', 'هاي تاك صيني'],
    ['SODAL POLY / MULTIBOND', 'بولي سودال مالتي بوند'], ['SODAL POLY / SOUDAFLEX', 'بولي سودال سودافلكس'], ['SODAL POLY', 'بولي سودال'],
    ['SODAL FIX ALL HIGH TACK', 'سودال فيكس أول هاي تاك'], ['SODAL EPOXY', 'إيبوكسي سودال'], ['SOUDAL - SPRAY SILICONE 400 ML', 'سبراي سيليكون سودال 400 مل'],
    ['SODAL SILICONE 280 NES', 'سيليكون سودال 280 مل'], ['SODAL- SILICONE 280 ML NES', 'سيليكون سودال 280 مل'], ['SODAL - SILICONE 280 ML NES / 1013', 'سيليكون سودال 280 مل'],
    ['SODAL- SILICONE 300 ML NES', 'سيليكون سودال 300 مل'], ['SOUDAL SILICONE NES 280 ML', 'سيليكون سودال 280 مل'], ['Silicone bala acid china', 'سيليكون بلا أسيد صيني'],
    ['KAWETSHOUK 2.5', 'كاوتشوك 2.5'], ['KAWETSHOUK 3.5', 'كاوتشوك 3.5'], ['KAWETSHOUK 4.5', 'كاوتشوك 4.5'], ['KAWETSHOUK 21*26', 'كاوتشوك 21*26'],
    ['KAWETSHOUK CADRE 2000', 'كاوتشوك كادر 2000'], ['KAWETSHOUK DARFE 2000', 'كاوتشوك درفة 2000'], ['KAWETSHOUK MONKHOL 4.5', 'كاوتشوك منخل 4.5']
  ];
  // Products the owner asked to leave out of the catalogue (they stay in Inventory)
  const HIDE = new Set(['Berghe 3/16 * 3/8', 'APHISE 2000', 'MONKHOL FIBER 120 RMEDE', 'KAAB TEMPERED GLASS'].map(x => String(x).toLowerCase().replace(/[^a-z0-9*.]+/g, '')));
  const hidden = p => { const n = String(p.name || '').toLowerCase(); return HIDE.has(n.replace(/[^a-z0-9*.]+/g, '')) || (/\bmonkhol\b/.test(n) && /\bfalet\b/.test(n)); };   // MONKHOL FALET: only the fiber ones are shown
  // Arabic names whose products show as one row even without colours (labels come from the English names)
  const MERGE = new Set(['غال 7.5'].map(x => x.replace(/\s+/g, '')));
  const merged = ar => MERGE.has(String(ar || '').replace(/\s+/g, ''));
  const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9*.]+/g, '');
  let MAP = null;
  const map = () => MAP || (MAP = Object.fromEntries(L.map(([e, a]) => [key(e), a])));
  // every size of these is one catalogue row (sizes show as labels)
  // every size has its own row: "BERGHI JAMEE 3*4/10" → "برغي جمع 3*4/10"
  const PRE = [[/^berghi?e?\s*jamee\s*fodde\s*/i, 'برغي جمع فضي '], [/^berghi?e?\s*jamee\s*/i, 'برغي جمع '], [/^berghi?e?\s*tabbe\s*(fodde\s*)?/i, 'برغي طبة ']];
  const tidy = x => x.replace(/\s*\/\s*(\d+)\s*pcs$/i, ' - $1 حبه').replace(/\s+/g, ' ').trim();
  // whole families shown as one row (all colours): every word must be in the English name
  const FAMILY = [[['crystal', 'wesh', 'wahad'], 'مسكه راسور 2000 وجه واحد'], [['crystal', 'weshen'], 'مسكه راسور 2000 وجهين']];
  const lookup = p => { const b = Catalog.baseName(p), k = key(b), lw = String(p.name || '').toLowerCase().split(/[^a-z0-9]+/);
    const fam = FAMILY.find(([ws]) => ws.every(w => lw.includes(w))); if (fam) return fam[1];
    if (map()[k]) return map()[k];
    if (lw.includes('monkhol') && lw.includes('falet')) { const n = (b.match(/\d+/) || [''])[0]; return ('منخل فالت ' + n).trim(); }   // MONKHOL 150 FALET / MONKHOL FALET 150
    const r = PRE.find(([re]) => re.test(b)); return r ? tidy(r[1] + b.replace(r[0], '')) : undefined; };
  function run() {
    if (window.desktop && window.desktop.platform) return 0;            // only the PC fills them; the tablet and iPhone get them by sync
    if (!S.setting('olive_v1')) {   // the colour "Wood 2005" is called Olive now (colour only, names stay)
      DB.all("SELECT id FROM products WHERE lower(trim(COALESCE(color,''))) IN ('wood 2005','wood2005','2005')").forEach(p => DB.update('products', p.id, { color: 'Olive' }));
      S.setSetting('olive_v1', '1');
    }
    if (!S.setting('tempered_v1')) {   // every pss / sss / tempered item goes in one category: Tempered Glass Accessories
      const NAME = 'Tempered Glass Accessories';
      let cat = DB.one('SELECT id, name FROM categories WHERE name=?', [NAME]) || DB.one("SELECT id, name FROM categories WHERE lower(name) LIKE '%tempered%' ORDER BY name='Tempered Glass Fittings' DESC LIMIT 1");
      if (!cat) cat = { id: DB.insert('categories', { name: NAME }), name: NAME };
      else if (cat.name !== NAME && !DB.one('SELECT id FROM categories WHERE name=?', [NAME])) DB.update('categories', cat.id, { name: NAME });
      const cid = cat.id || DB.val('SELECT id FROM categories WHERE name=?', [NAME]);
      DB.all('SELECT id, name, category_id FROM products').forEach(p => { if ((/\b(pss|sss)\b/i.test(p.name) || /tempered/i.test(p.name)) && p.category_id !== cid) DB.update('products', p.id, { category_id: cid }); });
      S.setSetting('tempered_v1', '1');
    }
    if (!S.setting('efel_ared_price_v1')) {   // Efel ared (both finishes) sells at $9
      DB.all('SELECT id, name, price FROM products').forEach(p => { if (/^\s*efel\s+ared\b/i.test(p.name) && +p.price !== 9) DB.update('products', p.id, { price: 9 }); });
      S.setSetting('efel_ared_price_v1', '1');
    }
    if (!S.setting('rivets_v1')) {   // rivets and the ASFAR screws are listed with Screws & Fasteners
      const to = DB.val("SELECT id FROM categories WHERE lower(name) LIKE 'screws%' ORDER BY name LIMIT 1");
      const from = DB.val("SELECT id FROM categories WHERE lower(name)='rivets'");
      if (to) DB.all('SELECT id, name, category_id FROM products').forEach(p => { if ((from && p.category_id === from) || /\b(tebshim|rivets?)\b/i.test(p.name) || /^\s*berghi?e?\s+asfar\b/i.test(p.name)) { if (p.category_id !== to) DB.update('products', p.id, { category_id: to }); } });
      S.setSetting('rivets_v1', '1');
    }
    if (S.setting('arabic_names_v1')) return 0;
    let n = 0;
    DB.all("SELECT id, name, color FROM products WHERE active=1 AND (name_ar IS NULL OR name_ar='')").forEach(p => {
      const a = lookup(p); if (a) { DB.update('products', p.id, { name_ar: a }); n++; }
    });
    S.setSetting('arabic_names_v1', '1');
    return n;
  }
  return { run, lookup, key, hidden, merged, count: () => L.length };
})();
