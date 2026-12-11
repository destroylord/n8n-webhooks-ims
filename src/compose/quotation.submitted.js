// SPH diajukan -> Pemilik untuk persetujuan.
const t = d.totals || {};
return [{
  audience: 'staff', setting: 'staff.quotation.submitted', role: 'pemilik',
  text: lines(
    '📝 *SPH menunggu persetujuan*',
    `${d.code || '-'}${d.revision ? ' (rev. ' + d.revision + ')' : ''}`,
    d.title ? `Judul: ${d.title}` : null,
    `Pelanggan: ${(d.customer && d.customer.name) || '-'}`,
    `Total: *${rupiah(t.grandTotal)}*`,
    t.discountTotal ? `Diskon: ${rupiah(t.discountTotal)}` : null,
    d.validUntil ? `Berlaku s.d.: ${tanggal(d.validUntil)}` : null,
    '',
    'Silakan tinjau dan setujui/tolak di ERP.',
  ),
}];
