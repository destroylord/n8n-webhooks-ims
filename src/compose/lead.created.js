// Prospek baru -> tim Penjualan.
return [{
  audience: 'staff', setting: 'staff.lead.created', role: 'penjualan',
  text: lines(
    `🆕 *Prospek baru* ${d.reference || ''}`.trim(),
    d.source ? `Sumber: ${d.source}${d.channel ? ' / ' + d.channel : ''}` : null,
    d.needs ? `Kebutuhan: ${d.needs}` : null,
    d.createdAt ? `Masuk: ${tanggalWaktu(d.createdAt)}` : null,
    '',
    'Silakan tindak lanjuti di ERP.',
  ),
}];
