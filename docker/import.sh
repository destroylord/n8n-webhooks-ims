#!/bin/sh
# Impor kredensial + workflow ke n8n lalu publish. Aman diulang (ID tetap -> menimpa).
# Syarat: kontainer n8n sudah pernah start sekali (kunci enkripsi diinisialisasi saat itu).
# Boleh dijalankan saat n8n sedang berjalan; perubahan diterapkan otomatis.
#   docker compose --profile setup run --rm n8n-import
set -eu
umask 077
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "==> Impor kredensial (dari env, tidak ditulis ke log)"
node /setup/make-credentials.cjs > "$TMP/credentials.json"
n8n import:credentials --input="$TMP/credentials.json" >/dev/null
rm -f "$TMP/credentials.json"

echo "==> Impor workflow dari /workflows"
n8n import:workflow --separate --input=/workflows

if [ "${PUBLISH_WORKFLOWS:-true}" = "true" ]; then
  # Urutan penting: sub-workflow dulu, baru pemanggilnya (n8n menolak sebaliknya).
  for id in erpWaSendSub0001 erpGroupSales001 erpGroupFinance1 erpGroupService1 erpGroupReturns1 erpGroupSystem01 erpIngressMain01 erpHousekeeping1; do
    echo "==> Publish $id"
    n8n publish:workflow --id="$id" || echo "    (gagal publish $id, aktifkan manual di UI)"
  done
fi
echo "==> Selesai."
