/* Arabic names for products whose Lebanese trade name is clear.
   Runs once on the PC: fills only EMPTY Arabic names (never overwrites what you typed), then syncs to the other devices. */
const ArabicNames = (() => {
  const L = [
    ['BERGHI ASKARI 3.9*11', 'برغي عسكري 3.9*11'], ['BERGHE ASFAR 100*5', 'برغي أصفر 100*5'], ['BERGHE ASFAR 50*5', 'برغي أصفر 50*5'], ['BERGHI ASFAR 70*5', 'برغي أصفر 70*5'],
    ['berghe ras rishe 8*1/2', 'برغي رأس ريشة 8*1/2'],
    ['RISHE 4MM', 'ريشة 4 ملم'], ['RISHE 5MM', 'ريشة 5 ملم'], ['RISHE 6 MM', 'ريشة 6 ملم'], ['RISHE 8 MM', 'ريشة 8 ملم'], ['RISHE 10 MM', 'ريشة 10 ملم'], ['RISHE SDS 6MM', 'ريشة SDS 6 ملم'],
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
    ['DOULEB CRYSTAL 34MM 10', 'دولاب كريستال 34 ملم 10'], ['DOULEB CRYSTAL WASAT 8.5', 'دولاب كريستال وسط 8.5'], ['DOULEB SOMART 10 MM', 'دولاب سمارت 10 ملم'],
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
  const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9*.]+/g, '');
  let MAP = null;
  const map = () => MAP || (MAP = Object.fromEntries(L.map(([e, a]) => [key(e), a])));
  const lookup = p => map()[key(Catalog.baseName(p))];
  function run() {
    if (window.desktop && window.desktop.platform) return 0;            // only the PC fills them; the tablet and iPhone get them by sync
    if (S.setting('arabic_names_v1')) return 0;
    let n = 0;
    DB.all("SELECT id, name, color FROM products WHERE active=1 AND (name_ar IS NULL OR name_ar='')").forEach(p => {
      const a = lookup(p); if (a) { DB.update('products', p.id, { name_ar: a }); n++; }
    });
    S.setSetting('arabic_names_v1', '1');
    return n;
  }
  return { run, lookup, key, count: () => L.length };
})();
