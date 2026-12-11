// SPH menang (informatif, mati bawaan) -> Pemilik + Penjualan.
const text = lines(
  `🏆 *SPH menang*: ${d.code || '-'}`,
  `Pelanggan: ${(d.customer && d.customer.name) || '-'}`,
  `Nilai: *${rupiah(d.totals && d.totals.grandTotal)}*`,
  d.salesOrder && d.salesOrder.code ? `Sales order: ${d.salesOrder.code}` : null,
);
return [
  { audience: 'staff', setting: 'staff.quotation.won', role: 'pemilik', text },
  { audience: 'staff', setting: 'staff.quotation.won', role: 'penjualan', text },
];
