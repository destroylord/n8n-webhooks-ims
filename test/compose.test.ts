// Uji unit: helper format + setiap node Compose terhadap fixture.
//   npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HELPERS = readFileSync(join(ROOT, 'src/lib/helpers.js'), 'utf8');
const FIXTURES = JSON.parse(readFileSync(join(ROOT, 'fixtures/events.json'), 'utf8'));
const h = new Function(`${HELPERS}\nreturn { rupiah, tanggal, tanggalWaktu, normalizePhone, maskPhone };`)();

test('rupiah: integer sen tanpa float', () => {
  assert.equal(h.rupiah(150000000), 'Rp1.500.000');
  assert.equal(h.rupiah(0), 'Rp0');
  assert.equal(h.rupiah(5), 'Rp0,05');
  assert.equal(h.rupiah(150050), 'Rp1.500,50');
  assert.equal(h.rupiah(-250000), '-Rp2.500');
  assert.equal(h.rupiah('900719925474099100'), 'Rp9.007.199.254.740.991');
  assert.equal(h.rupiah(10n ** 20n), 'Rp1.000.000.000.000.000.000');
  assert.equal(h.rupiah(1.5), '-');
  assert.equal(h.rupiah(null), '-');
});

test('tanggal bisnis & timestamp Asia/Jakarta', () => {
  assert.equal(h.tanggal('2026-12-11'), '11 Desember 2026');
  assert.equal(h.tanggal('2027-01-01'), '1 Januari 2027');
  assert.equal(h.tanggalWaktu('2026-12-11T03:00:00.000Z'), '11 Desember 2026 10.00 WIB');
  assert.equal(h.tanggalWaktu('2026-12-31T18:30:00.000Z'), '1 Januari 2027 01.30 WIB');
});

test('normalisasi & penyamaran nomor', () => {
  for (const x of ['0812-3456-7890', '+62 812 3456 7890', '6281234567890', '81234567890', '(0812) 34567890', '0062812345678 90'])
    assert.equal(h.normalizePhone(x), '6281234567890', x);
  assert.equal(h.normalizePhone('12345'), null);
  assert.equal(h.normalizePhone(''), null);
  assert.equal(h.normalizePhone(null), null);
  assert.equal(h.maskPhone('6281234567890'), '62812*****890');
});

const composeDir = join(ROOT, 'src/compose');
for (const f of readdirSync(composeDir).filter((x) => x.endsWith('.js'))) {
  const topic = f.replace(/\.js$/, '');
  test(`compose ${topic}`, () => {
    assert.ok(FIXTURES[topic], `fixture ${topic} ada`);
    const fn = new Function('ev', 'd', `${HELPERS}\n${readFileSync(join(composeDir, f), 'utf8')}`);
    const ev = { id: 'evt_1', topic, occurredAt: '2026-12-11T03:00:00.000Z', data: FIXTURES[topic] };
    const msgs = fn(ev, ev.data);
    assert.ok(Array.isArray(msgs));
    assert.ok(msgs.length > 0, 'fixture menghasilkan minimal satu pesan');
    for (const m of msgs) {
      assert.match(m.audience, /^(staff|customer|supplier)$/);
      assert.match(m.setting, new RegExp(`^(staff|customer|supplier)\\.`));
      assert.ok(m.role || m.phone || m.fallbackRole, 'punya tujuan');
      assert.equal(typeof m.text, 'string');
      assert.ok(m.text.length > 10);
      assert.doesNotMatch(m.text, /undefined|NaN|\[object Object\]/);
      if (m.audience !== 'staff') assert.match(m.text, /CV Inti Multi Solusi/);
    }
  });
}

test('compose: nominal tampil dalam Rupiah', () => {
  const fn = new Function('ev', 'd', `${HELPERS}\n${readFileSync(join(composeDir, 'quotation.submitted.js'), 'utf8')}`);
  const [m] = fn({ id: 'x', topic: 'quotation.submitted', data: FIXTURES['quotation.submitted'] }, FIXTURES['quotation.submitted']);
  assert.match(m.text, /Rp165\.945\.000/);
});

test('compose: supplier_bill.due hanya untuk overdue', () => {
  const fn = new Function('ev', 'd', `${HELPERS}\n${readFileSync(join(composeDir, 'supplier_bill.due.js'), 'utf8')}`);
  const d = { ...FIXTURES['supplier_bill.due'], stage: 'upcoming' };
  assert.deepEqual(fn({ id: 'x', topic: 'supplier_bill.due', data: d }, d), []);
});
