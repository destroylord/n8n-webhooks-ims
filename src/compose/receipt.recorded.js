// Pembayaran diterima -> pelanggan (mati bawaan); info Keuangan + Pemilik (mati bawaan).
const c = d.customer || {};
const inv = d.invoice || {};
const lunas = inv.outstandingTotal === 0 || inv.outstandingTotal === '0';
const staffText = `💰 Pembayaran ${rupiah(d.amount)} dari ${c.name || '-'} untuk faktur ${inv.code || '-'} (${lunas ? 'LUNAS' : 'sisa ' + rupiah(inv.outstandingTotal)}).`;
return [
  {
    audience: 'customer', setting: 'customer.receipt.recorded', phone: waNumber(c), name: c.name,
    text: lines(
      sapa(c.name),
      '',
      `Kami telah menerima pembayaran sebesar *${rupiah(d.amount)}* pada ${tanggal(d.receivedDate)}${inv.code ? ' untuk faktur ' + inv.code : ''}.`,
      d.withholdingAmount ? `Potongan pajak (PPh) tercatat: ${rupiah(d.withholdingAmount)}` : null,
      lunas ? 'Status faktur: *LUNAS*.' : `Sisa tagihan: *${rupiah(inv.outstandingTotal)}*`,
      d.code ? `No. kuitansi: ${d.code}` : null,
      '',
      PENUTUP,
    ),
  },
  { audience: 'staff', setting: 'staff.receipt.recorded', role: 'keuangan', text: staffText },
  { audience: 'staff', setting: 'staff.receipt.recorded', role: 'pemilik', text: staffText },
];
