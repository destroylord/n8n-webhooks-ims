// Lisensi akan/sudah habis -> pelanggan (mati bawaan); info Penjualan (mati bawaan).
const c = d.customer || {};
const app = d.application || {};
const prod = [app.name, d.packageName].filter(Boolean).join(' - ') || 'layanan Anda';
const ended = d.stage === 'ended';
return [
  {
    audience: 'customer', setting: 'customer.license.due', phone: waNumber(c), name: c.name,
    text: lines(
      sapa(c.name),
      '',
      ended
        ? `Lisensi *${prod}* (kontrak ${d.code || '-'}) telah berakhir pada ${tanggal(d.endDate)}.`
        : `Lisensi *${prod}* (kontrak ${d.code || '-'}) akan berakhir dalam ${hari(d.daysLeft)}, pada ${tanggal(d.endDate)}.`,
      ended && d.graceEndsOn ? `Layanan masih dapat digunakan sampai ${tanggal(d.graceEndsOn)} (masa tenggang).` : null,
      '',
      'Silakan balas pesan ini untuk perpanjangan.',
      '',
      PENUTUP,
    ),
  },
  {
    audience: 'staff', setting: 'staff.license.due', role: 'penjualan',
    text: `🔑 Lisensi ${prod} milik ${c.name || '-'} ${ended ? 'sudah berakhir' : 'berakhir dalam ' + hari(d.daysLeft)} (${tanggal(d.endDate)}). Kontrak ${d.code || '-'}.`,
  },
];
