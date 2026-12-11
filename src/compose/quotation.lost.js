// SPH kalah (informatif, mati bawaan) -> Pemilik.
return [{
  audience: 'staff', setting: 'staff.quotation.lost', role: 'pemilik',
  text: lines(
    `❌ *SPH kalah*: ${d.code || '-'}`,
    `Pelanggan: ${(d.customer && d.customer.name) || '-'}`,
    `Nilai: ${rupiah(d.totals && d.totals.grandTotal)}`,
    d.lostReason ? `Alasan: ${d.lostReason}` : null,
  ),
}];
