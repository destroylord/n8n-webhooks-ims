// SPH disetujui (informatif, mati bawaan) -> Penjualan.
return [{
  audience: 'staff', setting: 'staff.quotation.approved', role: 'penjualan',
  text: lines(
    `✅ *SPH disetujui*: ${d.code || '-'}${d.revision ? ' (rev. ' + d.revision + ')' : ''}`,
    `Pelanggan: ${(d.customer && d.customer.name) || '-'}`,
    `Total: ${rupiah(d.totals && d.totals.grandTotal)}`,
    '',
    'SPH siap dikirim ke pelanggan dari ERP.',
  ),
}];
