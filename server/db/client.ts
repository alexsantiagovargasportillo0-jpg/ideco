import { Pool } from 'pg';

const globalForPg = globalThis as unknown as {
  __miPortalPgPool?: Pool;
  __miPortalPgUrl?: string;
};

function normalizeConnectionString(raw: string | undefined): string {
  if (!raw) return '';
  let value = raw.trim();
  if (value.startsWith('DATABASE_URL=')) {
    value = value.slice('DATABASE_URL='.length).trim();
  }
  if (value.startsWith('psql ')) {
    value = value.slice('psql '.length).trim();
  }
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

export function isDatabaseConfigured(): boolean {
  return normalizeConnectionString(process.env.DATABASE_URL).length > 0;
}

export function getPool(): Pool {
  const connectionString = normalizeConnectionString(process.env.DATABASE_URL);
  if (!connectionString) {
    throw new Error('DATABASE_URL_NOT_CONFIGURED');
  }

  if (!globalForPg.__miPortalPgPool || globalForPg.__miPortalPgUrl !== connectionString) {
    if (globalForPg.__miPortalPgPool) {
      void globalForPg.__miPortalPgPool.end().catch(() => {});
    }
    const useSsl = !connectionString.includes('sslmode=disable');
    globalForPg.__miPortalPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });
    globalForPg.__miPortalPgUrl = connectionString;
  }

  return globalForPg.__miPortalPgPool;
}
