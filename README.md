# Otomasi n8n untuk ERP Entragate (CV Inti Multi Solusi)

Proyek n8n self-host yang **terpisah dari ERP**. ERP hanya mengirim event bisnis lewat
webhook bertanda tangan HMAC. Proyek ini memverifikasi event, menolak event ganda, lalu
meneruskannya ke WhatsApp staf dan pelanggan. Semua logika WA, teks pesan, dan (nanti) AI
ada di sini; ERP tidak tahu apa-apa tentang n8n atau WhatsApp.

```
ERP ──POST /webhook/erp-events (HMAC)──▶ 00 Ingress ──200 cepat──▶ ERP
                                            │ async
                     ┌──────────┬───────────┼───────────┬──────────┐
                10 Penjualan  20 Keuangan  30 Layanan  40 Retur  50 Sistem
                     └── Compose per topik → Tentukan penerima ──┘
                                            ▼
                                   90 Kirim WA (waha | meta | dryrun)
                                            ▼
                                 automation.message_log (audit)
```

## Isi repo

| Path | Isi |
|---|---|
| `docker-compose.yml` | n8n + Postgres + Caddy (HTTPS otomatis), WAHA (profil `waha`), job impor (profil `setup`) |
| `compose.local.yml` | Override uji lokal tanpa domain (http://localhost:5678) |
| `.env.example` | Nama variabel saja. Salin ke `.env` (tidak ikut repo) |
| `db/init/01-automation.sql` | Skema `automation`: dedup, penerima, sakelar, log audit |
| `workflows/*.json` | Workflow siap impor (**dibangkitkan**, jangan diedit manual) |
| `src/compose/<topik>.js` | Teks pesan, satu file = satu node "Compose" per topik |
| `src/lib/helpers.js` | Format Rupiah (integer sen, tanpa float), tanggal Asia/Jakarta, normalisasi nomor 62… |
| `src/nodes/*.js` | Node Code lain: verifikasi HMAC, penentuan penerima, kirim WA, hasil kirim |
| `scripts/build-workflows.ts` | Membangun `workflows/*.json` dari `src/` |
| `scripts/send-test-event.ts` | Mengirim event palsu bertanda tangan benar, untuk uji tanpa ERP |
| `fixtures/events.json` | Contoh payload setiap topik |
| `test/` | Uji unit helper + semua Compose (`npm test`) |

Butuh Node.js ≥ 22.18 (menjalankan `.ts` langsung, tanpa dependensi npm) di laptop admin.
Server hanya butuh Docker.

## Workflow

| File | Nama di n8n | Fungsi |
|---|---|---|
| `00-erp-ingress.json` | 00 ERP Ingress (webhook) | Webhook `POST /webhook/erp-events`: verifikasi HMAC dari raw body (constant-time, ±5 menit), dedup `X-Webhook-Id`, balas 200, teruskan async |
| `10-penjualan.json` | 10 Penjualan | `lead.*`, `quotation.*` |
| `20-keuangan.json` | 20 Keuangan | `invoice.issued`, `receipt.recorded`, `supplier_bill.*` |
| `30-layanan.json` | 30 Layanan | `service_ticket.updated`, `license.due` |
| `40-retur.json` | 40 Retur | `purchase_return.updated`, `sales_return.updated` |
| `50-sistem.json` | 50 Sistem | `n8n.selftest` (pesan uji dari skrip, bukan dari ERP) |
| `90-kirim-wa.json` | 90 Kirim WA | Satu-satunya tempat yang tahu penyedia WA. Retry 3x, catat audit |
| `91-housekeeping.json` | 91 Housekeeping | Tiap 02.00: hapus id event > 7 hari, log audit > 365 hari |

Respons webhook:

| Kasus | HTTP | Body |
|---|---|---|
| Event baru valid | 200 | `{"ok":true,"id":"…","duplicate":false}` |
| Event ganda | 200 | `{"ok":true,"id":"…","duplicate":true}` (tidak dikirim ulang) |
| `webhook.test` (tombol Uji ERP) | 200 | tanpa pesan WA |
| Tanda tangan salah / tidak ada | 401 | `invalid_signature` / `missing_signature` |
| Timestamp > 5 menit | 401 | `timestamp_out_of_range` |
| Body bukan JSON event | 400 | `invalid_json` / `invalid_event` |
| `ERP_WEBHOOK_SECRET` belum diisi, DB mati | 500 | ERP akan mencoba ulang (8x / 24 jam) |

Topik yang belum dikenal tetap dibalas 200 dan dicatat sebagai sudah diterima, tanpa pesan.

## Instalasi (server)

Prasyarat: VPS Linux dengan Docker + Compose plugin, port 80/443 terbuka, DNS A record
`[ISI: n8n.domain]` → IP server.

```bash
git clone <repo> n8n-erp && cd n8n-erp
cp .env.example .env
# isi .env: N8N_HOST, ACME_EMAIL, POSTGRES_PASSWORD, N8N_ENCRYPTION_KEY,
# ERP_WEBHOOK_SECRET (diisi setelah langkah "Daftarkan webhook"), WA_PROVIDER
openssl rand -hex 32   # untuk POSTGRES_PASSWORD / N8N_ENCRYPTION_KEY / WAHA_API_KEY

docker compose up -d                       # postgres, n8n, caddy (sertifikat otomatis)
# bila WA_PROVIDER=waha:
docker compose --profile waha up -d
```

1. Buka `https://<N8N_HOST>` → buat akun owner n8n (pakai kata sandi kuat + aktifkan 2FA).
2. Impor kredensial + workflow dan publish (n8n harus **sudah pernah jalan** sekali,
   karena kunci enkripsi diinisialisasi saat start pertama):
   ```bash
   docker compose --profile setup run --rm n8n-import
   ```
   Aman diulang kapan saja (ID tetap → menimpa versi lama). Kredensial dibuat dari
   `.env` di dalam kontainer sementara lalu dihapus; nilainya tersimpan terenkripsi di n8n.
3. Isi penerima staf (lihat "Konfigurasi penerima & sakelar").
4. Uji (lihat "Cara menguji").

> **Pin versi**: setelah uji lolos, isi `N8N_VERSION` dengan versi yang terbukti jalan
> (proyek ini diuji dengan n8n **3.5.6**), supaya `docker compose pull` tidak
> memperbarui diam-diam.

### WhatsApp

`WA_PROVIDER` di `.env`:

- `dryrun` (bawaan): tidak mengirim apa pun, hanya mencatat `dry_run` di log audit.
  Cocok untuk uji awal.
- `waha`: nomor khusus perusahaan lewat WAHA. Jalankan profil `waha`, buka dashboard
  lewat tunnel SSH (`ssh -L 3000:127.0.0.1:3000 user@server`, lalu http://localhost:3000),
  buat sesi `default` dan pindai QR dari HP nomor perusahaan. WAHA tidak dibuka ke internet.
- `meta`: Meta WhatsApp Cloud API. Isi `META_PHONE_NUMBER_ID` dan `META_ACCESS_TOKEN`
  (System User token permanen), lalu jalankan ulang impor supaya kredensial terisi.
  **Catatan**: Meta hanya mengizinkan teks bebas dalam 24 jam setelah penerima mengirim
  pesan. Notifikasi inisiatif bisnis wajib memakai *template* yang disetujui Meta. Node
  "Meta Cloud API" saat ini mengirim teks biasa, jadi sebelum go-live dengan Meta, teks di
  `src/compose/` perlu didaftarkan sebagai template dan node tersebut diubah ke
  `type: "template"`.

Setelah mengubah `WA_PROVIDER`: `docker compose up -d --force-recreate n8n`.
Ganti penyedia cukup di workflow "90 Kirim WA"; workflow lain tidak perlu diubah.

## Daftarkan webhook dan kunci API di ERP

### Webhook (ERP → n8n)

ERP → menu **Integrasi → Webhook** (butuh izin `integration:manage`):

1. URL: `https://<N8N_HOST>/webhook/erp-events`
2. Topik: centang semua topik di tabel di bawah (atau sesuai kebutuhan).
3. Simpan. Salin **rahasia HMAC** (hanya ditampilkan sekali) ke `.env`:
   `ERP_WEBHOOK_SECRET=…`, lalu `docker compose up -d --force-recreate n8n`.
4. Klik **Uji** di ERP → harus 2xx. Di n8n: Executions → "00 ERP Ingress" sukses.

Rotasi rahasia tanpa downtime: isi `ERP_WEBHOOK_SECRET=baru,lama`, restart n8n, perbarui
rahasia di ERP, lalu hapus nilai lama.

### Kunci API (n8n → ERP)

ERP → menu **Integrasi → Kunci API**. Buat dua kunci (`epk_…`), masing-masing bertindak
sebagai pembuatnya dan dibatasi scope:

1. **n8n-notifikasi**: hanya baca. Disiapkan untuk kebutuhan baca data tambahan
   (mis. `getQuotationPdfLink`); tahap 1 belum memanggil ERP karena payload webhook sudah
   lengkap.
2. **n8n-asisten**: untuk tahap 2 (MCP). **Tanpa** izin approve/issue/send.

Simpan di n8n sebagai Credential "Header Auth" (`Authorization` = `Bearer epk_…`),
**bukan** di node atau repo. Base URL: `[ISI: https://api.domain]`.

## Topik dan pesan

Staf (sakelar **nyala** bawaan, yang mendesak saja):

| Topik | Penerima | Kapan |
|---|---|---|
| `quotation.submitted` | `pemilik` | SPH menunggu persetujuan |
| `lead.created` | `penjualan` | Prospek baru |
| `lead.follow_up_due` | owner prospek (nomor dari payload), cadangan `penjualan` | Follow-up jatuh tempo/terlambat |
| `quotation.follow_up_due` | owner SPH, cadangan `penjualan` | 3 hari, 7 hari, akan kedaluwarsa |
| `supplier_bill.due` | `keuangan` + `pemilik` | Hanya `stage = overdue` |
| `service_ticket.updated` | `layanan_pelanggan` | Hanya `change = created` |

Staf informatif (sakelar **mati** bawaan): `quotation.approved/lost/won/sent`,
`invoice.issued`, `receipt.recorded`, `supplier_bill.recorded`, `license.due`,
`purchase_return.updated`, `sales_return.updated`.

Pelanggan/pemasok (**semua mati** sampai teks disetujui Pemilik): SPH terkirim (+ link PDF),
faktur terbit, pembayaran diterima, tiket diperbarui, lisensi akan/sudah habis, retur
penjualan, dan retur pembelian ke PIC pemasok. Nomor pelanggan: `whatsapp`, lalu `phone`.

Aturan format: nominal adalah integer sen (`150000000` → `Rp1.500.000`), diformat sebagai
string tanpa float; tanggal bisnis `YYYY-MM-DD` dibaca apa adanya (Asia/Jakarta); timestamp
dikonversi ke WIB; nomor dinormalisasi ke `62…`.

### Mengubah teks pesan

1. Edit `src/compose/<topik>.js` (variabel `d` = `data` payload, `ev` = event; helper:
   `rupiah`, `tanggal`, `tanggalWaktu`, `sapa`, `lines`, `waNumber`, `hari`, `PENUTUP`).
2. `npm test` lalu `npm run build`.
3. Impor ulang: `docker compose --profile setup run --rm n8n-import`.

Mengedit langsung di UI n8n juga bisa, tetapi akan tertimpa saat impor berikutnya.

## Konfigurasi penerima & sakelar

Disimpan di Postgres (skema `automation`), bukan di node:

```bash
docker compose exec postgres psql -U n8n -d n8n
```

```sql
-- Penerima staf per peran: pemilik, penjualan, keuangan, layanan_pelanggan, admin, tim_uji
INSERT INTO automation.recipients (role, name, phone) VALUES
  ('pemilik',           'Nama Pemilik', '0812xxxxxxx'),
  ('penjualan',         'Nama Sales',   '0812xxxxxxx'),
  ('keuangan',          'Nama Keuangan','0812xxxxxxx'),
  ('layanan_pelanggan', 'Nama CS',      '0812xxxxxxx'),
  ('admin',             'Bilal',        '0812xxxxxxx'),
  ('tim_uji',           'Grup uji',     '0812xxxxxxx');
-- Nonaktifkan sementara: UPDATE automation.recipients SET active = false WHERE phone = '0812…';

-- Sakelar per jenis pesan (kunci yang tidak ada = mati)
SELECT key, enabled, description FROM automation.notification_settings ORDER BY key;
UPDATE automation.notification_settings SET enabled = true WHERE key = 'customer.quotation.sent';

-- Audit kirim (nomor tersamar, teks tidak disimpan)
SELECT created_at, topic, audience, recipient_role, recipient_masked, status, error
FROM automation.message_log ORDER BY id DESC LIMIT 50;
```

Perubahan berlaku pada event berikutnya, tanpa restart.
Status audit: `sent`, `failed`, `dry_run`, `skipped_disabled`, `skipped_no_number`.

## Cara menguji

### Uji unit (tanpa Docker)

```bash
npm test
```

### Uji ujung ke ujung (tanpa ERP)

Isi `ERP_TEST_WEBHOOK_URL` dan `ERP_WEBHOOK_SECRET` di `.env` laptop (rahasia yang sama
dengan server), pastikan peran `tim_uji` punya nomor:

```bash
npm run check                                   # semua skenario "Selesai bila"
node scripts/send-test-event.ts                 # pesan uji ke tim_uji
node scripts/send-test-event.ts --topic quotation.submitted
node scripts/send-test-event.ts --topic webhook.test
node scripts/send-test-event.ts --bad-signature # 401
node scripts/send-test-event.ts --expired       # 401
node scripts/send-test-event.ts --id evt_x      # ulangi dengan id sama -> duplicate:true
```

`npm run check` mengirim: event valid (2xx, ≤ 10 detik), event ganda (2xx, `duplicate:true`),
tanda tangan salah (401), timestamp kedaluwarsa (401), dan `webhook.test` (2xx).

### Uji lokal di laptop (tanpa domain)

```bash
cp .env.example .env    # isi minimal POSTGRES_PASSWORD, N8N_ENCRYPTION_KEY, ERP_WEBHOOK_SECRET
                        # ERP_TEST_WEBHOOK_URL=http://localhost:5678/webhook/erp-events
docker compose -f docker-compose.yml -f compose.local.yml up -d
docker compose -f docker-compose.yml -f compose.local.yml --profile setup run --rm n8n-import
npm run check
```

## Checklist go-live

- [ ] DNS `[ISI: n8n.domain]` mengarah ke server; `https://<N8N_HOST>` tampil dengan sertifikat valid.
- [ ] Akun owner n8n dibuat, 2FA aktif, pendaftaran pengguna lain ditutup.
- [ ] `.env` lengkap, izin file `chmod 600 .env`, **cadangan `N8N_ENCRYPTION_KEY`** disimpan di password manager.
- [ ] `N8N_VERSION` dipin ke versi yang sudah diuji.
- [ ] Impor dijalankan; 8 workflow ter-publish (Workflows → status Published/Active).
- [ ] Penerima staf diisi di `automation.recipients` (termasuk `tim_uji` dan `admin`).
- [ ] WA: sesi WAHA tersambung (status WORKING) atau token Meta + template siap; `WA_PROVIDER` bukan `dryrun`.
- [ ] Webhook terdaftar di ERP; rahasia di `.env`; tombol **Uji** → 2xx.
- [ ] `npm run check` dari laptop: semua LULUS, pesan uji masuk ke nomor tim.
- [ ] Pesan staf nyata dicoba (mis. ajukan SPH uji → Pemilik menerima WA).
- [ ] Teks pesan pelanggan disetujui Pemilik **sebelum** sakelar `customer.*` dinyalakan (satu per satu).
- [ ] Kunci API ERP "n8n-notifikasi" (baca saja) dan "n8n-asisten" (tanpa approve/issue/send) dibuat, disimpan sebagai Credential n8n.
- [ ] Backup terjadwal berjalan dan sudah dicoba dipulihkan sekali.
- [ ] Tidak ada rahasia di repo (`git grep -nE 'epk_|whsec|sha256='` hanya menemukan contoh/kode).

## Backup & pemulihan

Yang perlu dicadangkan:

1. **Database Postgres** (workflow, kredensial terenkripsi, riwayat, tabel `automation`):
   ```bash
   mkdir -p backups
   docker compose exec -T postgres pg_dump -U n8n -d n8n -Fc > backups/n8n-$(date +%F).dump
   ```
   Cron harian di server (simpan 14 hari, salin ke luar server):
   ```cron
   30 1 * * * cd /opt/n8n-erp && docker compose exec -T postgres pg_dump -U n8n -d n8n -Fc > backups/n8n-$(date +\%F).dump && find backups -name '*.dump' -mtime +14 -delete
   ```
2. **`.env`** (terutama `N8N_ENCRYPTION_KEY`): tanpa kunci ini kredensial di backup tidak bisa dibuka.
3. **Volume `waha_sessions`** (bila WAHA): tanpa ini nomor WA harus dipindai ulang.
4. Workflow juga ada di repo (`workflows/*.json`), jadi bisa diimpor ulang kapan saja.

Pemulihan:

```bash
docker compose up -d postgres
docker compose exec -T postgres pg_restore -U n8n -d n8n --clean --if-exists < backups/n8n-YYYY-MM-DD.dump
docker compose up -d
```

## Keamanan & privasi

- Tidak ada rahasia di repo. `.env` di-`.gitignore`; kredensial API WA/DB disimpan
  terenkripsi di n8n (dibuat oleh job impor dari `.env`).
- `ERP_WEBHOOK_SECRET` dibaca node Code lewat `$env` (karena node Code tidak bisa membaca
  Credential). Konsekuensinya `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`: siapa pun yang bisa
  mengedit workflow bisa membaca env n8n. Batasi akun editor n8n. Token WAHA/Meta **tidak**
  dimasukkan ke env kontainer n8n.
- Log audit hanya menyimpan nomor tersamar (`62812*****890`) tanpa isi pesan.
- Data eksekusi n8n berisi payload (nomor pelanggan) dan dihapus otomatis setelah 7 hari
  (`EXECUTIONS_DATA_MAX_AGE=168`). Untuk lebih ketat: `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`.
- WAHA dan Postgres tidak dibuka ke internet; hanya Caddy (80/443).

## Tahap 2: asisten AI WhatsApp (belum dibuat)

Sengaja belum ada di repo; dikerjakan setelah tahap 1 berjalan. Rancangannya:

- Chat masuk WA (webhook WAHA `message` / webhook Meta) → workflow baru "60 Asisten" →
  AI Agent n8n `[ISI: penyedia model + batas token]` → tool **MCP Client** ke
  `POST [ISI: https://api.domain]/mcp` dengan Credential kunci **n8n-asisten**; setiap tool
  harus dinyalakan dulu di ERP.
- Hanya urusan perusahaan; bila ragu, serahkan ke admin (peran `admin`, Bilal) lewat
  "90 Kirim WA".
- Hanya SPH yang bisa dinegosiasi: AI boleh `reviseQuotation` + `submitQuotation`, tidak
  pernah `decideQuotation`/`markQuotationSent`. Faktur final.
- Persetujuan via WA dengan kunci Pemilik: hanya setelah verifikasi nomor pengirim adalah
  nomor Pemilik (rencana ke depan).

## Struktur pengembangan

```bash
npm test                 # uji unit helper + compose
npm run build            # src/ -> workflows/*.json
npm run check            # uji penerimaan ke webhook (butuh .env)
```

ID workflow (`erpIngressMain01`, …) dan kredensial (`credAutomationDb`, …) dibuat tetap di
`scripts/build-workflows.ts` dan `docker/make-credentials.cjs`; jangan diubah tanpa
menyesuaikan keduanya.
