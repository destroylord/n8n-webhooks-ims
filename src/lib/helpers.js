// Helper bersama untuk node Code n8n.
// File ini disisipkan apa adanya ke setiap node "Compose" dan node lain yang
// membutuhkannya oleh scripts/build-workflows.ts. Tulis sebagai JavaScript
// murni tanpa import/export dan tanpa dependensi.

const COMPANY = 'CV Inti Multi Solusi';

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/**
 * Integer sen rupiah -> "Rp1.500.000" (atau "Rp1.500.000,50" bila ada sen).
 * Tanpa float: diproses sebagai string digit.
 */
function rupiah(sen) {
  if (sen === null || sen === undefined || sen === '') return '-';
  let s;
  if (typeof sen === 'bigint') s = sen.toString();
  else if (typeof sen === 'number' && Number.isInteger(sen)) s = BigInt(sen).toString();
  else if (typeof sen === 'string' && /^-?\d+$/.test(sen.trim())) s = sen.trim();
  else return '-';
  let neg = false;
  if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  s = s.replace(/^0+(?=\d)/, '').padStart(3, '0');
  const whole = s.slice(0, -2).replace(/^0+(?=\d)/, '');
  const cents = s.slice(-2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const isZero = /^0+$/.test(whole) && cents === '00';
  return (neg && !isZero ? '-' : '') + 'Rp' + grouped + (cents === '00' ? '' : ',' + cents);
}

/** "2026-12-11" -> "11 Desember 2026". Tanggal bisnis: dibaca apa adanya (Asia/Jakarta). */
function tanggal(ymd) {
  if (!ymd) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd));
  if (!m) return String(ymd);
  // Timestamp lengkap (ada jam) dikonversi ke Asia/Jakarta dulu.
  if (String(ymd).length > 10 && /T/.test(String(ymd))) return tanggalWaktu(ymd, false);
  return `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}`;
}

/** ISO timestamp -> "11 Desember 2026 10.00 WIB" dalam zona Asia/Jakarta. */
function tanggalWaktu(iso, withTime = true) {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  const parts = {};
  for (const p of new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(dt)) parts[p.type] = p.value;
  const d = `${Number(parts.day)} ${BULAN[Number(parts.month) - 1]} ${parts.year}`;
  return withTime ? `${d} ${parts.hour}.${parts.minute} WIB` : d;
}

/** Nomor Indonesia -> "62…" (hanya digit). Null bila tidak valid. */
function normalizePhone(raw) {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/[^\d+]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  s = s.replace(/\D/g, '');
  if (s.startsWith('0062')) s = s.slice(2);
  if (s.startsWith('0')) s = '62' + s.slice(1);
  else if (s.startsWith('8')) s = '62' + s;
  if (!/^62\d{8,13}$/.test(s)) return null;
  return s;
}

/** "6281234567890" -> "62812*****890" untuk log audit. */
function maskPhone(p) {
  if (!p) return null;
  const s = String(p);
  if (s.length <= 7) return s.replace(/\d/g, '*');
  return s.slice(0, 5) + '*'.repeat(s.length - 8) + s.slice(-3);
}

/** Sapaan aman: "Bapak/Ibu PT Maju" -> dipakai di awal pesan pelanggan. */
function sapa(name) {
  return name ? `Yth. ${name},` : 'Yth. Bapak/Ibu,';
}

/** Gabung baris, buang baris kosong berlebih (null/undefined/false dilewati). */
function lines(...xs) {
  return xs.filter((x) => x !== null && x !== undefined && x !== false).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Nomor WA pelanggan: utamakan whatsapp, lalu phone. */
function waNumber(c) {
  if (!c) return null;
  return c.whatsapp || c.phone || null;
}

function hari(n) {
  const x = Number(n);
  return Number.isFinite(x) ? `${Math.abs(x)} hari` : '-';
}

const PENUTUP = `Terima kasih.\n${COMPANY}`;
