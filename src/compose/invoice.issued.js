// Faktur terbit -> pelanggan (mati bawaan); info Keuangan (mati bawaan).
const c = d.customer || {};
return [
  {
    audience: 'customer', setting: 'customer.invoice.issued', phone: waNumber(c), name: c.name,
    text: lines(
      sapa(c.name),
      '',
      `Faktur *${d.code || ''}* telah terbit${d.title ? ' untuk ' + d.title : ''}.`,
      d.orderCode ? `No. pesanan: ${d.orderCode}` : null,
      `Tanggal faktur: ${tanggal(d.issueDate)}`,
      `Jatuh tempo: *${tanggal(d.dueDate)}*`,
      `Total: *${rupiah(d.grandTotal)}*`,
      d.outstandingTotal != null && d.outstandingTotal !== d.grandTotal ? `Sisa tagihan: ${rupiah(d.outstandingTotal)}` : null,
      '',
      'Dokumen faktur dikirim terpisah melalui email. Mohon konfirmasi bila pembayaran sudah dilakukan.',
      '',
      PENUTUP,
    ),
  },
  {
    audience: 'staff', setting: 'staff.invoice.issued', role: 'keuangan',
    text: `🧾 Faktur ${d.code || '-'} terbit untuk ${c.name || '-'}: ${rupiah(d.grandTotal)}, jatuh tempo ${tanggal(d.dueDate)}.`,
  },
];
