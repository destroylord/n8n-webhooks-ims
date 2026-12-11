// SPH terkirim -> pelanggan (+ link PDF). Mati bawaan.
// Opsional: info ke owner SPH (mati bawaan).
const c = d.customer || {};
const o = d.owner || null;
const out = [{
  audience: 'customer', setting: 'customer.quotation.sent',
  phone: waNumber(c), name: c.name,
  text: lines(
    sapa(c.name),
    '',
    `Berikut kami sampaikan Surat Penawaran Harga (SPH) *${d.code || ''}*${d.title ? ' untuk ' + d.title : ''}.`,
    `Total penawaran: *${rupiah(d.grandTotal)}*`,
    d.validUntil ? `Berlaku sampai: ${tanggal(d.validUntil)}` : null,
    d.pdf && d.pdf.url ? `\nUnduh SPH (PDF): ${d.pdf.url}` : null,
    d.pdf && d.pdf.expiresAt ? `Tautan berlaku sampai ${tanggalWaktu(d.pdf.expiresAt)}.` : null,
    '',
    o && o.name ? `Bila ada pertanyaan, silakan hubungi ${o.name}${o.phone ? ' (' + o.phone + ')' : ''}.` : 'Bila ada pertanyaan, silakan balas pesan ini.',
    '',
    PENUTUP,
  ),
}];
if (o) {
  out.push({
    audience: 'staff', setting: 'staff.quotation.sent', phone: o.phone, name: o.name, fallbackRole: 'penjualan',
    text: `📤 SPH ${d.code || '-'} sudah dikirim ke ${c.name || 'pelanggan'} (${rupiah(d.grandTotal)}).`,
  });
}
return out;
