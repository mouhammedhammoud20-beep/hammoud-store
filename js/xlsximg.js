/* Reads pictures out of an .xlsx file and tells which sheet row each one belongs to.
   Handles pictures floating over cells (Insert > Picture) and Excel 365 "Place in cell" pictures. */
window.XlsxImages = (function () {
  const txt = u8 => new TextDecoder().decode(u8);
  const file = (wb, p) => { const f = wb.files && (wb.files[p] || wb.files['/' + p]); return f && f.content ? new Uint8Array(f.content) : null; };
  const norm = (base, target) => { if (target.startsWith('/')) return target.slice(1); const parts = base.split('/'); parts.pop(); for (const s of target.split('/')) { if (s === '..') parts.pop(); else if (s !== '.') parts.push(s); } return parts.join('/'); };
  function rels(wb, partPath) {
    const dir = partPath.split('/'); const name = dir.pop(); const relPath = dir.join('/') + '/_rels/' + name + '.rels';
    const x = file(wb, relPath); const out = {}; if (!x) return out;
    const s = txt(x); const re = /<Relationship\b[^>]*>/g; let m;
    while ((m = re.exec(s))) { const id = (m[0].match(/Id="([^"]+)"/) || [])[1]; const t = (m[0].match(/Target="([^"]+)"/) || [])[1]; if (id && t) out[id] = norm(partPath, t); }
    return out;
  }
  function sheetPath(wb, sheetName) {
    const wbx = txt(file(wb, 'xl/workbook.xml') || new Uint8Array()); const wr = rels(wb, 'xl/workbook.xml');
    const re = /<sheet\b[^>]*>/g; let m, first = null;
    while ((m = re.exec(wbx))) { const nm = (m[0].match(/name="([^"]+)"/) || [])[1]; const rid = (m[0].match(/r:id="([^"]+)"/) || [])[1]; const p = wr[rid]; if (!first) first = p; if (nm === sheetName) return p; }
    return first || 'xl/worksheets/sheet1.xml';
  }
  const colNum = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  // returns { [rowIndex0]: { bytes, name, col } }
  function extract(wb, sheetName) {
    const out = {}; if (!wb.files) return out;
    const sp = sheetPath(wb, sheetName); const sx = file(wb, sp); if (!sx) return out; const sheetXml = txt(sx);
    const sr = rels(wb, sp);
    // 1) floating pictures
    for (const rid of (sheetXml.match(/<(?:\w+:)?drawing\b[^>]*r:id="([^"]+)"/g) || []).map(s => s.match(/r:id="([^"]+)"/)[1])) {
      const dp = sr[rid]; const dx = file(wb, dp); if (!dx) continue; const dxml = txt(dx); const dr = rels(wb, dp);
      const anchors = dxml.split(/<(?:\w+:)?(?:twoCellAnchor|oneCellAnchor|absoluteAnchor)\b/).slice(1);
      for (const a of anchors) {
        const from = a.match(/<(?:\w+:)?from>[\s\S]*?<(?:\w+:)?col>(\d+)<\/(?:\w+:)?col>[\s\S]*?<(?:\w+:)?row>(\d+)<\/(?:\w+:)?row>/); const emb = a.match(/r:embed="([^"]+)"/);
        if (!from || !emb) continue; const mp = dr[emb[1]]; const bytes = file(wb, mp); if (!bytes) continue;
        const row = +from[2]; if (!out[row]) out[row] = { bytes, name: mp.split('/').pop(), col: +from[1] };
      }
    }
    // 2) pictures placed inside cells (Excel 365): cell vm="n" -> metadata -> rich value -> image
    const rvRelX = file(wb, 'xl/richData/richValueRel.xml');
    if (rvRelX && /vm="/.test(sheetXml)) {
      const relIds = (txt(rvRelX).match(/<rel\b[^>]*r:id="([^"]+)"/g) || []).map(s => s.match(/r:id="([^"]+)"/)[1]);
      const rvr = rels(wb, 'xl/richData/richValueRel.xml');
      const rvX = txt(file(wb, 'xl/richData/rdrichvalue.xml') || new Uint8Array());
      const rvs = rvX.split(/<rv\b/).slice(1).map(r => { const v = r.match(/<v[^>]*>([^<]*)<\/v>/); return v ? +v[1] : null; }); // first value = image index
      const meta = txt(file(wb, 'xl/metadata.xml') || new Uint8Array());
      const fut = (meta.match(/<futureMetadata[\s\S]*?<\/futureMetadata>/) || [''])[0];
      const futIdx = (fut.match(/<xlrd:rvb\b[^>]*i="(\d+)"/g) || []).map(s => +s.match(/i="(\d+)"/)[1]);
      const vmBlock = (meta.match(/<valueMetadata[\s\S]*?<\/valueMetadata>/) || [''])[0];
      const vmToFut = (vmBlock.match(/<bk>[\s\S]*?<\/bk>/g) || []).map(b => +((b.match(/v="(\d+)"/) || [0, 0])[1]));
      const cellRe = /<c\b[^>]*r="([A-Z]+)(\d+)"[^>]*vm="(\d+)"[^>]*>/g; let m;
      while ((m = cellRe.exec(sheetXml))) {
        const vm = +m[3] - 1; const fi = vmToFut[vm] ?? vm; const rvi = futIdx[fi] ?? fi; const imgIdx = rvs[rvi] ?? rvi;
        const mp = rvr[relIds[imgIdx]]; const bytes = mp && file(wb, mp); const row = +m[2] - 1;
        if (bytes && !out[row]) out[row] = { bytes, name: mp.split('/').pop(), col: colNum(m[1]) };
      }
    }
    return out;
  }
  return { extract };
})();
