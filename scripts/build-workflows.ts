/**
 * Membangun workflows/*.json (siap impor ke n8n) dari sumber di src/.
 *
 *   node scripts/build-workflows.ts
 *
 * Sumber kebenaran: src/lib/helpers.js (helper bersama), src/compose/<topik>.js
 * (satu node "Compose" per topik), src/nodes/*.js (node Code lain).
 * Jangan edit workflows/*.json secara manual: perubahan akan tertimpa.
 * ID workflow/kredensial/node dibuat tetap supaya impor ulang menimpa versi lama.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const HELPERS = read('src/lib/helpers.js');

export const WF = {
  ingress: 'erpIngressMain01',
  sales: 'erpGroupSales001',
  finance: 'erpGroupFinance1',
  service: 'erpGroupService1',
  returns: 'erpGroupReturns1',
  system: 'erpGroupSystem01',
  waSend: 'erpWaSendSub0001',
  housekeeping: 'erpHousekeeping1',
} as const;

export const CRED = {
  db: { id: 'credAutomationDb', name: 'Automation DB (Postgres)' },
  waha: { id: 'credWahaApiKey01', name: 'WAHA API Key' },
  meta: { id: 'credMetaWaToken1', name: 'Meta WhatsApp Token' },
};

export const GROUPS: Record<string, { id: string; name: string; topics: string[] }> = {
  sales: {
    id: WF.sales, name: '10 Penjualan (prospek & SPH)',
    topics: ['lead.created', 'lead.follow_up_due', 'quotation.submitted', 'quotation.approved', 'quotation.lost',
      'quotation.won', 'quotation.sent', 'quotation.follow_up_due'],
  },
  finance: {
    id: WF.finance, name: '20 Keuangan (faktur, pembayaran, tagihan pemasok)',
    topics: ['invoice.issued', 'receipt.recorded', 'supplier_bill.recorded', 'supplier_bill.due'],
  },
  service: {
    id: WF.service, name: '30 Layanan (tiket & lisensi)',
    topics: ['service_ticket.updated', 'license.due'],
  },
  returns: {
    id: WF.returns, name: '40 Retur (pembelian & penjualan)',
    topics: ['purchase_return.updated', 'sales_return.updated'],
  },
  system: {
    id: WF.system, name: '50 Sistem (pesan uji)',
    topics: ['n8n.selftest'],
  },
};

// ---------- util ----------
const uuid = (seed: string) => {
  const h = createHash('sha1').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

type Node = Record<string, unknown> & { name: string };
type Conn = Record<string, { main: Array<Array<{ node: string; type: 'main'; index: number }>> }>;

class Builder {
  nodes: Node[] = [];
  connections: Conn = {};
  wfId: string;
  constructor(wfId: string) { this.wfId = wfId; }
  add(name: string, type: string, typeVersion: number, position: [number, number], parameters: object, extra: object = {}) {
    this.nodes.push({ parameters, id: uuid(`${this.wfId}:${name}`), name, type, typeVersion, position, ...extra });
    return name;
  }
  link(from: string, to: string, outputIndex = 0) {
    const c = (this.connections[from] ??= { main: [] });
    while (c.main.length <= outputIndex) c.main.push([]);
    c.main[outputIndex].push({ node: to, type: 'main', index: 0 });
  }
  workflow(name: string, settings: object = {}, description = '') {
    return {
      id: this.wfId,
      name,
      description,
      nodes: this.nodes,
      connections: this.connections,
      active: false,
      settings: { executionOrder: 'v1', timezone: 'Asia/Jakarta', ...settings },
      pinData: {},
      meta: { templateCredsSetupCompleted: true },
      tags: [],
    };
  }
}

const withHelpers = (body: string) =>
  `// ===== helper bersama (src/lib/helpers.js), dibangkitkan otomatis =====\n${HELPERS}\n// ===== akhir helper =====\n\n${body}`;

const composeCode = (topic: string) => {
  const body = read(`src/compose/${topic}.js`);
  return withHelpers(
    `const ev = $('Event').first().json;\nconst d = ev.data || {};\n` +
    `const messages = (function compose(ev, d) {\n${body}\n})(ev, d) || [];\n` +
    `return messages.filter(Boolean).map((m) => ({ json: { topic: ev.topic, eventId: ev.id, ...m } }));\n`,
  );
};

const code = (jsCode: string, mode: 'runOnceForAllItems' | 'runOnceForEachItem' = 'runOnceForAllItems') =>
  mode === 'runOnceForAllItems' ? { jsCode } : { mode, jsCode };

const pgQuery = (query: string, replacement?: string) => ({
  operation: 'executeQuery',
  query,
  options: replacement ? { queryReplacement: replacement } : {},
});
const pgCred = { credentials: { postgres: CRED.db } };

const switchRules = (leftValue: string, keys: string[]) => ({
  rules: {
    values: keys.map((k) => ({
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: [{ id: uuid(`rule:${leftValue}:${k}`), leftValue, rightValue: k, operator: { type: 'string', operation: 'equals' } }],
        combinator: 'and',
      },
      renameOutput: true,
      outputKey: k,
    })),
  },
  options: {},
});

const execWorkflow = (id: string, cachedName: string, wait: boolean) => ({
  workflowId: { __rl: true, value: id, mode: 'id', cachedResultName: cachedName },
  workflowInputs: { mappingMode: 'defineBelow', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: true },
  mode: 'once',
  options: { waitForSubWorkflow: wait },
});

const sticky = (b: Builder, name: string, pos: [number, number], content: string, w = 420, h = 260) =>
  b.add(name, 'n8n-nodes-base.stickyNote', 1, pos, { content, width: w, height: h });

// ---------- 00 Ingress ----------
function ingress() {
  const b = new Builder(WF.ingress);
  sticky(b, 'Catatan', [-60, -320], [
    '## Penerima webhook ERP',
    'URL produksi: `https://<N8N_HOST>/webhook/erp-events`',
    '',
    '1. Verifikasi HMAC dari **raw body** + timestamp ±5 menit → 401 bila gagal',
    '2. Catat `X-Webhook-Id` (Postgres) → event ganda tetap 200 tanpa diproses',
    '3. Balas 200 secepatnya, lalu teruskan async ke workflow grup',
    '4. `webhook.test` → 200 tanpa pesan',
  ].join('\n'), 520, 240);
  const hook = b.add('Webhook ERP', 'n8n-nodes-base.webhook', 2, [0, 0], {
    httpMethod: 'POST', path: 'erp-events', responseMode: 'responseNode', options: { rawBody: true },
  }, { webhookId: uuid('webhook:erp-events') });
  const verify = b.add('Verifikasi tanda tangan', 'n8n-nodes-base.code', 2, [220, 0], code(read('src/nodes/verify.js')));
  const ok = b.add('Valid?', 'n8n-nodes-base.if', 2.2, [440, 0], {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{ id: uuid('if:ok'), leftValue: '={{ $json.ok }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and',
    },
    options: {},
  });
  const reject = b.add('Tolak', 'n8n-nodes-base.respondToWebhook', 1.1, [660, 160], {
    respondWith: 'json',
    responseBody: '={{ JSON.stringify({ ok: false, error: $json.reason }) }}',
    options: { responseCode: '={{ $json.status }}' },
  });
  const dedup = b.add('Tandai event (dedup)', 'n8n-nodes-base.postgres', 2.5, [660, -100], pgQuery(
    'WITH ins AS (\n  INSERT INTO automation.processed_events (event_id, topic) VALUES ($1, $2)\n  ON CONFLICT (event_id) DO NOTHING RETURNING 1\n)\nSELECT EXISTS (SELECT 1 FROM ins) AS is_new;',
    '={{ [$json.eventId, $json.topic] }}',
  ), pgCred);
  const accept = b.add('Terima (200)', 'n8n-nodes-base.respondToWebhook', 1.1, [880, -100], {
    respondWith: 'json',
    responseBody: "={{ JSON.stringify({ ok: true, id: $('Verifikasi tanda tangan').first().json.eventId, duplicate: !$json.is_new }) }}",
    options: { responseCode: 200 },
  });
  const dispatch = b.add('Siapkan dispatch', 'n8n-nodes-base.code', 2, [1100, -100], code([
    "// Setelah membalas ERP: hanya event baru dengan grup dikenal yang diteruskan.",
    "const v = $('Verifikasi tanda tangan').first().json;",
    "const isNew = $('Tandai event (dedup)').first().json.is_new === true;",
    "if (!isNew || !v.group || v.group === 'test') return [];",
    'return [{ json: { ...v.event, group: v.group } }];',
  ].join('\n')));
  const keys = Object.keys(GROUPS);
  const route = b.add('Pilih grup', 'n8n-nodes-base.switch', 3.2, [1320, -100], switchRules('={{ $json.group }}', keys));
  b.link(hook, verify); b.link(verify, ok); b.link(ok, dedup, 0); b.link(ok, reject, 1);
  b.link(dedup, accept); b.link(accept, dispatch); b.link(dispatch, route);
  keys.forEach((k, i) => {
    const n = b.add(`Teruskan: ${GROUPS[k].name}`, 'n8n-nodes-base.executeWorkflow', 1.2, [1580, -400 + i * 160],
      execWorkflow(GROUPS[k].id, GROUPS[k].name, false));
    b.link(route, n, i);
  });
  return b.workflow('00 ERP Ingress (webhook)', {}, 'Menerima webhook ERP, verifikasi HMAC, dedup, balas cepat, teruskan async.');
}

// ---------- grup topik ----------
function group(key: string) {
  const g = GROUPS[key];
  const b = new Builder(g.id);
  const ev = b.add('Event', 'n8n-nodes-base.executeWorkflowTrigger', 1.1, [0, 0], { inputSource: 'passthrough' });
  const cfg = b.add('Muat konfigurasi', 'n8n-nodes-base.postgres', 2.5, [220, 0], pgQuery([
    'SELECT',
    "  COALESCE((SELECT json_agg(json_build_object('role', role, 'name', name, 'phone', phone))",
    "            FROM automation.recipients WHERE active), '[]'::json) AS recipients,",
    "  COALESCE((SELECT json_object_agg(key, enabled) FROM automation.notification_settings), '{}'::json) AS settings;",
  ].join('\n')), pgCred);
  const sw = b.add('Pilih topik', 'n8n-nodes-base.switch', 3.2, [440, 0], switchRules("={{ $('Event').first().json.topic }}", g.topics));
  const resolve = b.add('Tentukan penerima', 'n8n-nodes-base.code', 2, [960, 0], code(withHelpers(read('src/nodes/resolve.js'))));
  const send = b.add('Kirim WA', 'n8n-nodes-base.executeWorkflow', 1.2, [1180, 0], execWorkflow(WF.waSend, '90 Kirim WA (sub-workflow)', true));
  b.link(ev, cfg); b.link(cfg, sw);
  const top = -((g.topics.length - 1) * 140) / 2;
  g.topics.forEach((t, i) => {
    const n = b.add(`Compose: ${t}`, 'n8n-nodes-base.code', 2, [700, top + i * 140], code(composeCode(t)));
    b.link(sw, n, i); b.link(n, resolve);
  });
  b.link(resolve, send);
  return b.workflow(g.name, { callerPolicy: 'workflowsFromSameOwner' },
    'Dipanggil oleh 00 ERP Ingress. Satu node Compose per topik; penerima & sakelar dari tabel automation.*');
}

// ---------- 90 Kirim WA ----------
function waSend() {
  const b = new Builder(WF.waSend);
  sticky(b, 'Catatan', [-40, -360], [
    '## Sub-workflow kirim WhatsApp',
    'Input per item: `to`, `text`, `topic`, `eventId`, `audience`, `role`, `action` (send|skip).',
    'Penyedia dipilih dengan env `WA_PROVIDER` = `waha` | `meta` | `dryrun`.',
    'Ganti penyedia cukup di sini; workflow lain tidak berubah.',
    'Setiap item dicatat di `automation.message_log` (nomor tersamar, tanpa teks).',
  ].join('\n'), 560, 220);
  const trig = b.add('Pesan', 'n8n-nodes-base.executeWorkflowTrigger', 1.1, [0, 0], { inputSource: 'passthrough' });
  const prep = b.add('Siapkan', 'n8n-nodes-base.code', 2, [220, 0], code(withHelpers(read('src/nodes/wa-prepare.js'))));
  const sw = b.add('Penyedia', 'n8n-nodes-base.switch', 3.2, [440, 0], switchRules('={{ $json.route }}', ['waha', 'meta', 'dryrun', 'skip']));
  const http = (name: string, pos: [number, number], cred: { id: string; name: string }) => b.add(name, 'n8n-nodes-base.httpRequest', 4.2, pos, {
    method: 'POST',
    url: '={{ $json.endpoint }}',
    authentication: 'genericCredentialType',
    genericAuthType: 'httpHeaderAuth',
    sendBody: true,
    specifyBody: 'json',
    jsonBody: '={{ JSON.stringify($json.body) }}',
    options: { timeout: 20000 },
  }, { credentials: { httpHeaderAuth: cred }, retryOnFail: true, maxTries: 3, waitBetweenTries: 3000, onError: 'continueErrorOutput' });
  const waha = http('WAHA sendText', [700, -200], CRED.waha);
  const meta = http('Meta Cloud API', [700, -40], CRED.meta);
  const result = b.add('Hasil kirim', 'n8n-nodes-base.code', 2, [960, 0], code(read('src/nodes/wa-result.js'), 'runOnceForEachItem'));
  const log = b.add('Catat audit', 'n8n-nodes-base.postgres', 2.5, [1180, 0], pgQuery(
    'INSERT INTO automation.message_log\n  (topic, event_id, audience, recipient_role, recipient_masked, provider, status, provider_message_id, error)\nVALUES ($1, $2, $3, NULLIF($4, \'\'), NULLIF($5, \'\'), $6, $7, NULLIF($8, \'\'), NULLIF($9, \'\'))\nRETURNING id, status;',
    "={{ [$json.topic, $json.event_id, $json.audience, $json.recipient_role || '', $json.recipient_masked || '', $json.provider, $json.status, $json.provider_message_id || '', $json.error || ''] }}",
  ), pgCred);
  b.link(trig, prep); b.link(prep, sw);
  b.link(sw, waha, 0); b.link(sw, meta, 1); b.link(sw, result, 2); b.link(sw, result, 3);
  b.link(waha, result, 0); b.link(waha, result, 1); b.link(meta, result, 0); b.link(meta, result, 1);
  b.link(result, log);
  return b.workflow('90 Kirim WA (sub-workflow)', { callerPolicy: 'workflowsFromSameOwner' },
    'Satu-satunya tempat yang tahu penyedia WhatsApp. Dipanggil oleh workflow grup.');
}

// ---------- 91 Housekeeping ----------
function housekeeping() {
  const b = new Builder(WF.housekeeping);
  const t = b.add('Setiap hari 02.00', 'n8n-nodes-base.scheduleTrigger', 1.2, [0, 0], {
    rule: { interval: [{ field: 'cronExpression', expression: '0 2 * * *' }] },
  });
  const q = b.add('Bersihkan data lama', 'n8n-nodes-base.postgres', 2.5, [240, 0], pgQuery([
    "WITH a AS (DELETE FROM automation.processed_events WHERE received_at < now() - interval '7 days' RETURNING 1),",
    "     b AS (DELETE FROM automation.message_log WHERE created_at < now() - interval '365 days' RETURNING 1)",
    'SELECT (SELECT count(*) FROM a) AS events_deleted, (SELECT count(*) FROM b) AS logs_deleted;',
  ].join('\n')), pgCred);
  b.link(t, q);
  return b.workflow('91 Housekeeping (bersihkan dedup & log)', {}, 'Hapus id event > 7 hari dan log audit > 365 hari.');
}

// ---------- tulis ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(ROOT, 'workflows');
  mkdirSync(out, { recursive: true });
  const files: Record<string, object> = {
    '00-erp-ingress.json': ingress(),
    '10-penjualan.json': group('sales'),
    '20-keuangan.json': group('finance'),
    '30-layanan.json': group('service'),
    '40-retur.json': group('returns'),
    '50-sistem.json': group('system'),
    '90-kirim-wa.json': waSend(),
    '91-housekeeping.json': housekeeping(),
  };
  for (const [f, wf] of Object.entries(files)) {
    writeFileSync(join(out, f), JSON.stringify(wf, null, 2) + '\n');
    console.log('ditulis workflows/' + f);
  }
}
