// Follow-up SPH jatuh tempo -> owner SPH, cadangan peran penjualan.
const o = d.owner || {};
const head = {
  sent_3d: `⏰ *Follow-up SPH* (${hari(d.daysSinceSent)} sejak dikirim)`,
  sent_7d: `⏰ *Follow-up SPH ke-2* (${hari(d.daysSinceSent)} sejak dikirim)`,
  expiring: `⚠️ *SPH segera kedaluwarsa* (sisa ${hari(d.daysLeft)})`,
}[d.stage] || '⏰ *Follow-up SPH*';
return [{
  audience: 'staff', setting: 'staff.quotation.follow_up_due',
  phone: o.phone, name: o.name, fallbackRole: 'penjualan',
  text: lines(
    head,
    `${d.code || '-'}${d.title ? ' - ' + d.title : ''}`,
    `Pelanggan: ${(d.customer && d.customer.name) || '-'}`,
    `Nilai: ${rupiah(d.grandTotal)}`,
    d.sentDate ? `Dikirim: ${tanggal(d.sentDate)}` : null,
    d.validUntil ? `Berlaku s.d.: ${tanggal(d.validUntil)}` : null,
    '',
    'Mohon hubungi pelanggan dan catat hasilnya di ERP.',
  ),
}];
