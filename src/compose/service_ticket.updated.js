// Tiket layanan: tiket BARU -> Layanan Pelanggan; status -> pelanggan (mati bawaan).
const c = d.customer || {};
const out = [];
if (d.change === 'created') {
  out.push({
    audience: 'staff', setting: 'staff.service_ticket.updated', role: 'layanan_pelanggan',
    text: lines(
      `🛠️ *Tiket layanan baru*: ${d.code || '-'}`,
      `Pelanggan: ${c.name || '-'}`,
      d.reporterName ? `Pelapor: ${d.reporterName}${d.reporterContact ? ' (' + d.reporterContact + ')' : ''}` : null,
      d.channel ? `Kanal: ${d.channel}` : null,
      d.complaint ? `Keluhan: ${d.complaint}` : null,
      `Garansi: ${d.inWarranty ? 'Ya' : 'Tidak'}`,
      '',
      'Mohon segera ditugaskan di ERP.',
    ),
  });
}
const status = {
  created: 'telah kami terima dan akan segera ditangani',
  assigned: `sudah ditugaskan kepada teknisi${d.assignee && d.assignee.name ? ' ' + d.assignee.name : ''}`,
  started: 'sedang dikerjakan',
  resolved: 'telah selesai dikerjakan',
  reopened: 'dibuka kembali dan akan ditindaklanjuti',
  closed: 'telah ditutup',
}[d.change];
if (status) {
  out.push({
    audience: 'customer', setting: 'customer.service_ticket.updated', phone: waNumber(c) || d.reporterContact, name: c.name,
    text: lines(
      sapa(c.name),
      '',
      `Tiket layanan *${d.code || ''}* ${status}.`,
      d.complaint ? `Keluhan: ${d.complaint}` : null,
      d.change === 'resolved' && d.resolution ? `Penanganan: ${d.resolution}` : null,
      d.change === 'resolved' && d.serviceCost ? `Biaya layanan: ${rupiah(d.serviceCost)}` : null,
      '',
      PENUTUP,
    ),
  });
}
return out;
