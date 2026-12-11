// Topik internal dari scripts/send-test-event.ts (bukan dari ERP) -> tim_uji.
return [{
  audience: 'staff', setting: 'staff.selftest', role: 'tim_uji',
  text: lines(
    '✅ *Pesan uji otomasi n8n*',
    `Event: ${ev.id}`,
    `Waktu: ${tanggalWaktu(ev.occurredAt)}`,
    d.note ? `Catatan: ${d.note}` : null,
    '',
    `Webhook ERP -> n8n -> WhatsApp berjalan. (${COMPANY})`,
  ),
}];
