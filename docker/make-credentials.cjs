// Menulis JSON kredensial n8n dari env ke stdout (dipanggil oleh import.sh).
// Hasilnya hanya ada sementara di /tmp kontainer dan langsung dihapus setelah impor.
// ID harus sama dengan scripts/build-workflows.ts (CRED).
const e = process.env;
const creds = [
  {
    id: 'credAutomationDb', name: 'Automation DB (Postgres)', type: 'postgres',
    data: {
      host: e.DB_POSTGRESDB_HOST || 'postgres', port: Number(e.DB_POSTGRESDB_PORT || 5432),
      database: e.POSTGRES_DB, user: e.POSTGRES_USER, password: e.POSTGRES_PASSWORD,
      ssl: 'disable', allowUnauthorizedCerts: false, maxConnections: 10,
    },
  },
  {
    id: 'credWahaApiKey01', name: 'WAHA API Key', type: 'httpHeaderAuth',
    data: { name: 'X-Api-Key', value: e.WAHA_API_KEY || 'BELUM_DIISI' },
  },
  {
    id: 'credMetaWaToken1', name: 'Meta WhatsApp Token', type: 'httpHeaderAuth',
    data: { name: 'Authorization', value: 'Bearer ' + (e.META_ACCESS_TOKEN || 'BELUM_DIISI') },
  },
];
process.stdout.write(JSON.stringify(creds));
