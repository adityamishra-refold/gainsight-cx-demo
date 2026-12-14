import pg from 'pg';

// numeric -> number, bigint (count) -> number, date -> 'YYYY-MM-DD' string (no timezone shifts)
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
pg.types.setTypeParser(1082, (v) => v);

const globalForPg = globalThis as unknown as { gscxPool?: pg.Pool };

export const pool: pg.Pool =
  globalForPg.gscxPool ??
  new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== 'production') globalForPg.gscxPool = pool;

export async function query<T extends pg.QueryResultRow = Record<string, unknown>>(text: string, params: unknown[] = []) {
  return pool.query<T>(text, params);
}
