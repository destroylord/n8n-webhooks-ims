// Tagihan pemasok dicatat (informatif, mati bawaan) -> Keuangan.
const s = d.supplier || {};
return [{
  audience: 'staff', setting: 'staff.supplier_bill.recorded', role: 'keuangan',
  text: lines(
    `📥 *Tagihan pemasok dicatat*: ${d.code || '-'}`,
    `Pemasok: ${s.name || '-'}${d.supplierInvoiceNumber ? ' (no. ' + d.supplierInvoiceNumber + ')' : ''}`,
    `Total: ${rupiah(d.grandTotal)}`,
    `Jatuh tempo: ${tanggal(d.dueDate)}`,
  ),
}];
