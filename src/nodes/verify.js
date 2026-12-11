// Node "Verifikasi tanda tangan" (workflow 00 Ingress).
// Memverifikasi X-Webhook-Signature dari RAW body (bukan JSON hasil parse ulang),
// perbandingan constant-time, toleransi timestamp 5 menit.
// Membutuhkan env n8n: NODE_FUNCTION_ALLOW_BUILTIN=crypto dan
// N8N_BLOCK_ENV_ACCESS_IN_NODE=false (untuk membaca ERP_WEBHOOK_SECRET).
const crypto = require('crypto');

const TOLERANCE_MS = Number($env.ERP_WEBHOOK_TOLERANCE_MS || 5 * 60 * 1000);
const GROUPS = {
  lead: 'sales', quotation: 'sales',
  invoice: 'finance', receipt: 'finance', supplier_bill: 'finance',
  service_ticket: 'service', license: 'service',
  purchase_return: 'returns', sales_return: 'returns',
  n8n: 'system',
};

const item = $input.first();
const h = item.json.headers || {};
const fail = (status, reason) => [{ json: { ok: false, status, reason } }];

// Rahasia boleh lebih dari satu (dipisah koma) untuk rotasi tanpa downtime.
const secrets = String($env.ERP_WEBHOOK_SECRET || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!secrets.length) return fail(500, 'webhook_secret_not_configured');

// Raw body dari opsi "Raw Body" node Webhook (properti biner "data").
let raw = null;
const bin = item.binary && item.binary.data;
if (bin && typeof bin.data === 'string' && bin.data.length && !bin.id) {
  raw = Buffer.from(bin.data, 'base64');
} else if (bin) {
  const hp = (typeof helpers !== 'undefined' && helpers) || this.helpers;
  raw = Buffer.from(await hp.getBinaryDataBuffer(0, 'data'));
}
if (!raw || !raw.length) return fail(400, 'empty_body');

const ts = String(h['x-webhook-timestamp'] || '');
const sig = String(h['x-webhook-signature'] || '');
if (!/^\d{10,16}$/.test(ts) || !sig.startsWith('sha256=')) return fail(401, 'missing_signature');
if (Math.abs(Date.now() - Number(ts)) > TOLERANCE_MS) return fail(401, 'timestamp_out_of_range');

const given = Buffer.from(sig.slice(7).trim().toLowerCase(), 'utf8');
let valid = false;
for (const secret of secrets) {
  const expected = Buffer.from(
    crypto.createHmac('sha256', secret).update(Buffer.concat([Buffer.from(ts + '.', 'utf8'), raw])).digest('hex'),
    'utf8',
  );
  if (given.length === expected.length && crypto.timingSafeEqual(given, expected)) valid = true;
}
if (!valid) return fail(401, 'invalid_signature');

let event;
try { event = JSON.parse(raw.toString('utf8')); } catch (e) { return fail(400, 'invalid_json'); }
if (!event || typeof event !== 'object' || typeof event.topic !== 'string') return fail(400, 'invalid_event');

const eventId = String(h['x-webhook-id'] || event.id || '').slice(0, 200);
if (!eventId) return fail(400, 'missing_event_id');

const topic = event.topic;
let group = null;
if (topic === 'webhook.test') group = 'test';
else if (topic === 'n8n.selftest') group = 'system';
else group = GROUPS[topic.split('.')[0]] || null;

return [{
  json: {
    ok: true, status: 200, reason: null, eventId, topic, group,
    event: { id: eventId, topic, version: event.version, occurredAt: event.occurredAt, aggregate: event.aggregate || null, data: event.data || {} },
  },
}];
