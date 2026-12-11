// Node "Hasil kirim" (workflow 90 Kirim WA), mode "Run Once for Each Item".
// Menyatukan hasil semua cabang menjadi satu baris log audit (tanpa teks pesan, nomor tersamar).
// Bentuk input:
//  - cabang dryrun/skip: item "Siapkan" apa adanya (_prepared + status)
//  - HTTP sukses: respons penyedia
//  - HTTP gagal (error output): item input + properti `error`
const p = $json._prepared ? $json : $('Siapkan').item.json;
let status;
let messageId = null;
let error = null;
if ($json.error) {
  status = 'failed';
  const e = $json.error;
  error = String((e && (e.message || e.description)) || JSON.stringify(e)).slice(0, 500);
} else if ($json._prepared) {
  status = $json.status || 'failed';
  if (!$json.status) error = 'tidak ada respons penyedia';
} else {
  status = 'sent';
  const r = $json;
  messageId = (r.messages && r.messages[0] && r.messages[0].id)
    || (r.id && (r.id._serialized || r.id.id || (typeof r.id === 'string' ? r.id : null)))
    || (r.key && r.key.id) || null;
}
return {
  json: {
    topic: p.topic, event_id: p.eventId, audience: p.audience, recipient_role: p.role,
    recipient_masked: p.masked, provider: p.provider, status,
    provider_message_id: messageId ? String(messageId).slice(0, 200) : null, error,
  },
};
