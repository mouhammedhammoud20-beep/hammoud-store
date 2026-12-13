/* Send an invoice/receipt to a customer on WhatsApp.
   Free route: save the PDF, open the chat with a ready summary, and the cashier attaches the PDF (Ctrl+V or drag).
   Fully automatic sending would need the paid-per-message WhatsApp Business Cloud API (a later upgrade). */
window.WA = (() => {
  const { esc } = UI;
  // Turn what people type ("70 848 009", "03-123456", "+961 70...", "00961...") into international digits
  function normalize(raw) {
    let d = String(raw || '').replace(/[^\d+]/g, '');
    if (!d) return '';
    const cc = String(S.setting('country_code') || '961').replace(/\D/g, '');
    const intl = d.startsWith('+') || d.startsWith('00');
    d = d.replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2);
    if (intl || (d.startsWith(cc) && d.length > cc.length + 6)) return d.startsWith(cc + '0') ? cc + d.slice(cc.length + 1) : d; // "+961 03…" → 9613…
    if (d.startsWith('0')) d = d.slice(1);
    return cc + d;
  }
  function message(s) {
    const lines = s.items.map(i => `• ${i.name} × ${UI.qty(i.qty)} = ${UI.money(i.qty * i.price)}`).join('\n');
    const due = S.r2(s.total - s.paid);
    const showLbp = S.setting('show_lbp') === '1';
    const vars = {
      customer: s.customer || I18N.tr('dear customer'), store: S.setting('store_name'), phone: S.setting('store_phone'),
      number: s.number, date: UI.fdate(s.date), items: lines,
      total: UI.money(s.total) + (showLbp ? ` (${UI.lbp(s.total)})` : ''),
      balance: due > 0.005 ? `\n${I18N.tr('Balance due')}: ${UI.money(due)}` : ''
    };
    const own = S.setting('wa_message'); const tpl = I18N.lang === 'ar' && own.trim() === S.DEFAULTS.wa_message.trim() ? I18N.tr('WA_TEMPLATE') : own;
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }
  async function send(s, html) {
    const phone0 = s.customer_phone || '';
    UI.modal({
      title: 'Send on WhatsApp', body: `
      <div class="grid" style="gap:12px">
      <label class="field"><span>Customer WhatsApp number</span><input class="input" name="phone" value="${esc(phone0)}" placeholder="70 123 456" dir="ltr"></label>
      <div class="muted" style="margin-top:-6px;font-size:12px" id="norm"></div>
      <label class="field"><span>Message</span><textarea class="input" name="msg" rows="9" style="font-family:inherit">${esc(message(s))}</textarea></label>
      <label class="chk"><input type="checkbox" name="pdf" checked> <span>Attach the invoice PDF</span></label>
      ${phone0 || !s.customer_id ? '' : `<label class="chk"><input type="checkbox" name="savephone" checked> <span>Save this number to the customer</span></label>`}
      <div class="muted" style="font-size:12px">${window.desktop && window.desktop.platform === 'web' ? 'The invoice PDF is prepared, then tap Share, choose WhatsApp and the customer. To send only the message, untick the PDF.' : window.desktop && window.desktop.whatsappPdf ? 'WhatsApp opens with the invoice PDF attached and the message as its caption. Press Send.' : 'The PDF is saved to “Hammoud Exports › Receipts”. In the chat press Ctrl+V or drag the file in, then press Send.'}</div>
      <div class="err-msg"></div></div>`,
      onMount: ov => { const i = ov.querySelector('[name=phone]'), n = ov.querySelector('#norm'); const upd = () => n.textContent = i.value ? '→ +' + normalize(i.value) : ''; i.oninput = upd; upd(); },
      actions: [{ label: 'Cancel', onClick: () => {} }, {
        label: `${UI.icon('wa')} Open WhatsApp`, cls: 'primary wa', onClick: async ov => {
          const f = UI.formData(ov); const phone = normalize(f.phone);
          if (phone.length < 9) throw new Error(I18N.tr('Enter a valid phone number.'));
          if (f.savephone && s.customer_id) DB.run('UPDATE partners SET phone=?, updated_at=? WHERE id=?', [f.phone, new Date().toISOString(), s.customer_id]);
          if (window.desktop && window.desktop.whatsappPdf) {
            const file = f.pdf ? await UI.savePdf(s.number, html, { auto: true, sub: 'Receipts' }) : null;
            UI.D(file ? await window.desktop.whatsappPdf(phone, f.msg, file) : await window.desktop.whatsapp(phone, f.msg));
            UI.toast(I18N.tr('WhatsApp opened. Check the chat and press Send.'), 'ok');
          } else if (window.desktop) {
            let file = null;
            if (f.pdf) { file = await UI.savePdf(s.number, html, { auto: true, sub: 'Receipts' }); if (file) { try { await window.desktop.clipFile(file); } catch (_) { } } }
            UI.D(await window.desktop.whatsapp(phone, f.msg, S.setting('wa_mode')));
            if (file) setTimeout(() => window.desktop.showFile(file), 1200);
            UI.toast(f.pdf ? I18N.tr('WhatsApp opened. Attach the PDF in the chat (Ctrl+V or drag) and press Send.') : I18N.tr('WhatsApp opened.'), 'ok');
          } else {
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(f.msg)}`, '_blank', 'noopener');
          }
          S.audit && S.audit('whatsapp', s.number + ' → +' + phone);
        }
      }]
    });
  }
  return { normalize, message, send };
})();
