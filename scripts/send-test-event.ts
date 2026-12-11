/**
 * Mengirim event palsu bertanda tangan (format sama persis dengan ERP) ke webhook n8n.
 *
 * Contoh:
 *   node scripts/send-test-event.ts                       # topik n8n.selftest -> pesan uji ke peran tim_uji
 *   node scripts/send-test-event.ts --topic quotation.submitted
 *   node scripts/send-test-event.ts --topic webhook.test  # seperti tombol "Uji" di ERP
 *   node scripts/send-test-event.ts --bad-signature       # harus 401
 *   node scripts/send-test-event.ts --expired             # harus 401
 *   node scripts/send-test-event.ts --id evt_123          # kirim ulang id yang sama -> 2xx, duplicate:true
 *   node scripts/send-test-event.ts --check               # jalankan semua skenario penerimaan
 *
 * Konfigurasi (env atau file .env di root repo):
 *   ERP_TEST_WEBHOOK_URL     mis. https://n8n.domain/webhook/erp-events
 *   ERP_WEBHOOK_SECRET  rahasia HMAC yang sama dengan di n8n (bila berisi beberapa, dipakai yang pertama)
 */
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(join(ROOT, '.env'))) process.loadEnvFile(join(ROOT, '.env'));

const FIXTURES: Record<string, unknown> = JSON.parse(readFileSync(join(ROOT, 'fixtures/events.json'), 'utf8'));

type Args = { topic: string; url: string; id?: string; badSignature: boolean; expired: boolean; check: boolean; help: boolean };

function parseArgs(argv: string[]): Args {
  const a: Args = {
    topic: 'n8n.selftest',
    url: process.env.ERP_TEST_WEBHOOK_URL || (process.env.N8N_HOST ? `https://${process.env.N8N_HOST}/webhook/erp-events` : ''),
    badSignature: false, expired: false, check: false, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--topic') a.topic = argv[++i];
    else if (k === '--url') a.url = argv[++i];
    else if (k === '--id') a.id = argv[++i];
    else if (k === '--bad-signature') a.badSignature = true;
    else if (k === '--expired') a.expired = true;
    else if (k === '--check') a.check = true;
    else if (k === '-h' || k === '--help') a.help = true;
    else throw new Error(`Argumen tidak dikenal: ${k}`);
  }
  return a;
}

export function sign(secret: string, timestamp: string, rawBody: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

type SendOpts = { url: string; secret: string; topic: string; id?: string; badSignature?: boolean; expired?: boolean };

async function send(o: SendOpts) {
  const id = o.id || `evt_test_${randomUUID()}`;
  if (!(o.topic in FIXTURES)) throw new Error(`Tidak ada fixture untuk topik "${o.topic}". Pilihan: ${Object.keys(FIXTURES).join(', ')}`);
  const body = {
    id,
    topic: o.topic,
    version: 1,
    occurredAt: new Date().toISOString(),
    aggregate: { type: o.topic.split('.')[0], id: `agg_${id.slice(-8)}` },
    data: FIXTURES[o.topic],
  };
  const raw = JSON.stringify(body);
  const ts = String(o.expired ? Date.now() - 6 * 60 * 1000 : Date.now());
  const signature = o.badSignature ? sign('rahasia-yang-salah', ts, raw) : sign(o.secret, ts, raw);
  const t0 = Date.now();
  const res = await fetch(o.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'ERP-Webhooks/1',
      'X-Webhook-Id': id,
      'X-Webhook-Timestamp': ts,
      'X-Webhook-Signature': signature,
    },
    body: raw,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* bukan JSON */ }
  return { id, status: res.status, ms: Date.now() - t0, json, text };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
    return;
  }
  const secret = String(process.env.ERP_WEBHOOK_SECRET || '').split(',')[0].trim();
  if (!args.url) throw new Error('Set ERP_TEST_WEBHOOK_URL (atau --url).');
  if (!secret) throw new Error('Set ERP_WEBHOOK_SECRET.');
  console.log(`Target: ${args.url}`);

  if (!args.check) {
    const r = await send({ url: args.url, secret, topic: args.topic, id: args.id, badSignature: args.badSignature, expired: args.expired });
    console.log(`${r.status} (${r.ms} ms) id=${r.id}\n${r.text}`);
    process.exitCode = r.status >= 200 && r.status < 300 ? 0 : 1;
    return;
  }

  // --check: skenario "Selesai bila"
  const results: Array<[string, boolean, string]> = [];
  const ok2xx = (s: number) => s >= 200 && s < 300;
  const first = await send({ url: args.url, secret, topic: 'n8n.selftest' });
  results.push(['tanda tangan benar -> 2xx (pesan uji ke tim_uji)', ok2xx(first.status) && first.json?.duplicate === false, `${first.status} ${first.text}`]);
  results.push(['balasan <= 10 detik', first.ms <= 10000, `${first.ms} ms`]);
  const dup = await send({ url: args.url, secret, topic: 'n8n.selftest', id: first.id });
  results.push(['event ganda -> 2xx, duplicate:true', ok2xx(dup.status) && dup.json?.duplicate === true, `${dup.status} ${dup.text}`]);
  const bad = await send({ url: args.url, secret, topic: 'n8n.selftest', badSignature: true });
  results.push(['tanda tangan salah -> 401', bad.status === 401, `${bad.status} ${bad.text}`]);
  const exp = await send({ url: args.url, secret, topic: 'n8n.selftest', expired: true });
  results.push(['timestamp kedaluwarsa -> 401', exp.status === 401, `${exp.status} ${exp.text}`]);
  const test = await send({ url: args.url, secret, topic: 'webhook.test' });
  results.push(['webhook.test -> 2xx tanpa pesan', ok2xx(test.status), `${test.status} ${test.text}`]);

  for (const [name, pass, detail] of results) console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${name}  [${detail}]`);
  console.log(`\nCek juga: pesan uji masuk ke nomor tim, dan tabel automation.message_log (event ${first.id}).`);
  process.exitCode = results.every((r) => r[1]) ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(String(e?.message || e)); process.exitCode = 1; });
}
