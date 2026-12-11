-- Skema data otomasi (terpisah dari tabel internal n8n).
-- Dijalankan otomatis oleh Postgres saat volume masih kosong, dan aman
-- dijalankan ulang kapan saja (idempoten):
--   docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < db/init/01-automation.sql

CREATE SCHEMA IF NOT EXISTS automation;

-- Event ERP yang sudah diterima (penolak event ganda). Dibersihkan > 7 hari
-- oleh workflow "91 Housekeeping".
CREATE TABLE IF NOT EXISTS automation.processed_events (
  event_id     text PRIMARY KEY,
  topic        text NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS processed_events_received_at_idx
  ON automation.processed_events (received_at);

-- Penerima staf per peran. Nomor boleh ditulis 08…, +62…, atau 62…;
-- workflow menormalkan ke 62….
-- Peran yang dipakai workflow: pemilik, penjualan, keuangan,
-- layanan_pelanggan, admin, tim_uji.
CREATE TABLE IF NOT EXISTS automation.recipients (
  role        text NOT NULL,
  name        text NOT NULL,
  phone       text NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  note        text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, phone)
);

-- Sakelar per jenis pesan. Kunci yang tidak ada = MATI.
CREATE TABLE IF NOT EXISTS automation.notification_settings (
  key          text PRIMARY KEY,
  enabled      boolean NOT NULL DEFAULT false,
  description  text,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

INSERT INTO automation.notification_settings (key, enabled, description) VALUES
  -- Staf: yang mendesak, NYALA bawaan
  ('staff.quotation.submitted',      true,  'SPH menunggu persetujuan -> Pemilik'),
  ('staff.lead.created',             true,  'Prospek baru -> Penjualan'),
  ('staff.lead.follow_up_due',       true,  'Follow-up prospek jatuh tempo -> owner prospek'),
  ('staff.quotation.follow_up_due',  true,  'Follow-up SPH jatuh tempo -> owner SPH'),
  ('staff.supplier_bill.due',        true,  'Tagihan pemasok lewat jatuh tempo -> Keuangan + Pemilik'),
  ('staff.service_ticket.updated',   true,  'Tiket layanan baru -> Layanan Pelanggan'),
  ('staff.selftest',                 true,  'Pesan uji dari scripts/send-test-event.ts -> tim_uji'),
  -- Staf: informatif, MATI bawaan
  ('staff.quotation.approved',       false, 'SPH disetujui -> owner SPH / Penjualan'),
  ('staff.quotation.lost',           false, 'SPH kalah -> Pemilik'),
  ('staff.quotation.won',            false, 'SPH menang -> Pemilik + Penjualan'),
  ('staff.quotation.sent',           false, 'SPH terkirim -> owner SPH'),
  ('staff.invoice.issued',           false, 'Faktur terbit -> Keuangan'),
  ('staff.receipt.recorded',         false, 'Pembayaran diterima -> Keuangan + Pemilik'),
  ('staff.supplier_bill.recorded',   false, 'Tagihan pemasok dicatat -> Keuangan'),
  ('staff.license.due',              false, 'Lisensi akan/sudah habis -> Penjualan'),
  ('staff.purchase_return.updated',  false, 'Retur pembelian berubah -> Keuangan'),
  ('staff.sales_return.updated',     false, 'Retur penjualan berubah -> Layanan Pelanggan'),
  -- Pelanggan/pemasok: SEMUA MATI sampai teks disetujui Pemilik
  ('customer.quotation.sent',        false, 'SPH terkirim + link PDF -> pelanggan'),
  ('customer.invoice.issued',        false, 'Faktur terbit -> pelanggan'),
  ('customer.receipt.recorded',      false, 'Pembayaran diterima -> pelanggan'),
  ('customer.service_ticket.updated',false, 'Status tiket layanan -> pelanggan'),
  ('customer.license.due',           false, 'Lisensi akan/sudah habis -> pelanggan'),
  ('customer.sales_return.updated',  false, 'Status retur penjualan -> pelanggan'),
  ('supplier.purchase_return.updated', false, 'Status retur pembelian -> PIC pemasok')
ON CONFLICT (key) DO NOTHING;

-- Jejak audit setiap upaya kirim (termasuk yang dilewati karena sakelar mati).
-- Nomor disimpan tersamar, teks pesan tidak disimpan.
CREATE TABLE IF NOT EXISTS automation.message_log (
  id                   bigserial PRIMARY KEY,
  created_at           timestamptz NOT NULL DEFAULT now(),
  topic                text NOT NULL,
  event_id             text NOT NULL,
  audience             text NOT NULL,           -- staff | customer | supplier
  recipient_role       text,
  recipient_masked     text,
  provider             text,
  status               text NOT NULL,           -- sent | failed | dry_run | skipped_disabled | skipped_no_number
  provider_message_id  text,
  error                text
);
CREATE INDEX IF NOT EXISTS message_log_created_at_idx ON automation.message_log (created_at);
CREATE INDEX IF NOT EXISTS message_log_event_idx ON automation.message_log (event_id);
