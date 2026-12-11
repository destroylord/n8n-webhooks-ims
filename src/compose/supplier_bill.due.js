// Tagihan pemasok: hanya yang LEWAT jatuh tempo (stage overdue) -> Keuangan + Pemilik.
if (d.stage !== 'overdue') return [];
const s = d.supplier || {};
const text = lines(
  `🚨 *Tagihan pemasok lewat jatuh tempo ${hari(d.daysLeft)}*`,
  `${d.code || '-'}${d.supplierInvoiceNumber ? ' (no. pemasok ' + d.supplierInvoiceNumber + ')' : ''}`,
  `Pemasok: ${s.name || '-'}`,
  `Jatuh tempo: ${tanggal(d.dueDate)}`,
  `Sisa tagihan: *${rupiah(d.outstandingTotal)}* dari ${rupiah(d.grandTotal)}`,
  '',
  'Mohon dijadwalkan pembayarannya.',
);
return [
  { audience: 'staff', setting: 'staff.supplier_bill.due', role: 'keuangan', text },
  { audience: 'staff', setting: 'staff.supplier_bill.due', role: 'pemilik', text },
];
