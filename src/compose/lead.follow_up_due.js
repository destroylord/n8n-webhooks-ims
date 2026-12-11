// Follow-up prospek jatuh tempo -> owner prospek (nomor dari payload),
// cadangan: peran penjualan.
const o = d.owner || {};
const head = d.stage === 'overdue'
  ? `⏰ *Follow-up prospek terlambat ${hari(d.daysOverdue)}*`
  : '⏰ *Follow-up prospek jatuh tempo hari ini*';
return [{
  audience: 'staff', setting: 'staff.lead.follow_up_due',
  phone: o.phone, name: o.name, fallbackRole: 'penjualan',
  text: lines(
    head,
    `Prospek: ${d.reference || '-'}`,
    d.needs ? `Kebutuhan: ${d.needs}` : null,
    d.estimatedValue != null ? `Estimasi nilai: ${rupiah(d.estimatedValue)}` : null,
    `Jatuh tempo: ${tanggal(d.dueDate)}`,
    o.name ? `PIC: ${o.name}` : null,
    '',
    'Mohon segera dihubungi dan perbarui status di ERP.',
  ),
}];
