// Retur penjualan -> pelanggan (mati bawaan); info Layanan Pelanggan (mati bawaan).
const c = d.customer || {};
const status = {
  submitted: 'telah kami terima dan sedang ditinjau',
  approved: 'telah disetujui',
  rejected: `tidak dapat kami setujui${d.rejectionReason ? ' (' + d.rejectionReason + ')' : ''}`,
  received: 'barangnya telah kami terima',
  cancelled: 'dibatalkan',
}[d.change];
const out = [{
  audience: 'staff', setting: 'staff.sales_return.updated', role: 'layanan_pelanggan',
  text: `↩️ Retur penjualan ${d.code || '-'} dari ${c.name || '-'}: ${d.change}. Nilai ${rupiah(d.totalAmount)}.`,
}];
if (status) {
  out.push({
    audience: 'customer', setting: 'customer.sales_return.updated', phone: waNumber(c), name: c.name,
    text: lines(
      sapa(c.name),
      '',
      `Pengajuan retur *${d.code || ''}*${d.orderCode ? ' (pesanan ' + d.orderCode + ')' : ''} ${status}.`,
      '',
      PENUTUP,
    ),
  });
}
return out;
