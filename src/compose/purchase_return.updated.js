// Retur pembelian -> PIC pemasok (mati bawaan); info Keuangan (mati bawaan).
const s = d.supplier || {};
const label = { submitted: 'diajukan', approved: 'disetujui', rejected: 'ditolak', shipped: 'dikirim', cancelled: 'dibatalkan' }[d.change] || d.status || d.change;
const items = (d.lines || []).slice(0, 10).map((l) => `- ${l.name || l.sku} x${l.quantity} ${l.unit || ''}`.trim());
const out = [{
  audience: 'staff', setting: 'staff.purchase_return.updated', role: 'keuangan',
  text: `↩️ Retur pembelian ${d.code || '-'} ke ${s.name || '-'} ${label}. Nilai ${rupiah(d.totalAmount)}.`,
}];
if (d.change === 'shipped' || d.change === 'cancelled') {
  out.push({
    audience: 'supplier', setting: 'supplier.purchase_return.updated', phone: s.picPhone || s.phone, name: s.picName || s.name,
    text: lines(
      sapa(s.picName || s.name),
      '',
      d.change === 'shipped'
        ? `Barang retur *${d.code || ''}*${d.purchaseOrderCode ? ' (PO ' + d.purchaseOrderCode + ')' : ''} telah kami kirim.`
        : `Retur *${d.code || ''}* kami batalkan.${d.cancelledReason ? ' Alasan: ' + d.cancelledReason : ''}`,
      d.change === 'shipped' && d.reason ? `Alasan retur: ${d.reason}` : null,
      d.change === 'shipped' && items.length ? items.join('\n') : null,
      '',
      PENUTUP,
    ),
  });
}
return out;
