// Node "Siapkan" (workflow 90 Kirim WA). Satu-satunya tempat yang tahu penyedia WA.
// WA_PROVIDER: waha | meta | dryrun (bawaan dryrun = tidak benar-benar mengirim).
const provider = String($env.WA_PROVIDER || 'dryrun').toLowerCase();
const wahaUrl = String($env.WAHA_URL || 'http://waha:3000').replace(/\/+$/, '');
const wahaSession = $env.WAHA_SESSION || 'default';
const metaVersion = $env.META_GRAPH_VERSION || 'v21.0';
const metaPhoneId = $env.META_PHONE_NUMBER_ID || '';

return $input.all().map(({ json: m }) => {
  const to = normalizePhone(m.to);
  const base = {
    _prepared: true,
    topic: m.topic || 'unknown', eventId: m.eventId || 'unknown', audience: m.audience || 'staff',
    role: m.role || null, masked: maskPhone(to), provider, text: m.text || '',
  };
  if (m.action === 'skip') return { json: { ...base, route: 'skip', status: m.skipReason || 'skipped_disabled' } };
  if (!to) return { json: { ...base, route: 'skip', status: 'skipped_no_number' } };
  if (!base.text) return { json: { ...base, route: 'skip', status: 'skipped_empty_text' } };
  if (provider === 'waha') {
    return { json: { ...base, route: 'waha', endpoint: wahaUrl + '/api/sendText',
      body: { session: wahaSession, chatId: to + '@c.us', text: base.text, linkPreview: true } } };
  }
  if (provider === 'meta') {
    return { json: { ...base, route: 'meta', endpoint: `https://graph.facebook.com/${metaVersion}/${metaPhoneId}/messages`,
      body: { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: true, body: base.text } } } };
  }
  return { json: { ...base, route: 'dryrun', status: 'dry_run' } };
});
