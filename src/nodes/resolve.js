// Node "Tentukan penerima" (workflow grup).
// Input: pesan dari node Compose {audience, setting, role?|phone?, name?, fallbackRole?, text}.
// Output: satu item per penerima untuk sub-workflow "90 Kirim WA".
// Sakelar mati / tanpa nomor tetap diteruskan (action=skip) supaya tercatat di audit.
const cfg = $('Muat konfigurasi').first().json || {};
const recipients = Array.isArray(cfg.recipients) ? cfg.recipients : [];
const settings = cfg.settings || {};

const byRole = (role) => recipients
  .filter((r) => r.role === role)
  .map((r) => ({ name: r.name, to: normalizePhone(r.phone) }))
  .filter((r) => r.to);

const out = [];
const seen = new Set();
for (const { json: m } of $input.all()) {
  const base = { topic: m.topic, eventId: m.eventId, audience: m.audience, setting: m.setting, text: m.text };
  if (settings[m.setting] !== true) {
    out.push({ json: { ...base, role: m.role || m.fallbackRole || m.audience, action: 'skip', skipReason: 'skipped_disabled' } });
    continue;
  }
  let targets = [];
  const direct = normalizePhone(m.phone);
  if (direct) targets = [{ name: m.name || null, to: direct }];
  else if (m.role) targets = byRole(m.role);
  else if (m.fallbackRole) targets = byRole(m.fallbackRole);
  const roleLabel = direct ? (m.audience === 'staff' ? 'owner' : m.audience) : (m.role || m.fallbackRole || m.audience);
  if (!targets.length) {
    out.push({ json: { ...base, role: roleLabel, action: 'skip', skipReason: 'skipped_no_number' } });
    continue;
  }
  for (const t of targets) {
    const key = t.to + '|' + m.text;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ json: { ...base, role: roleLabel, name: t.name, to: t.to, action: 'send' } });
  }
}
return out;
