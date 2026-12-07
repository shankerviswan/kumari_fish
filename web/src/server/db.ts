import pg from "pg";

pg.types.setTypeParser(20, (value) => Number(value));

let pool: pg.Pool | undefined;

export function databaseName(connectionString: string): string {
  // libpq socket URLs look like postgresql://user@/dbname?host=/socket.
  // The WHATWG URL parser rejects that empty host, so read the path directly.
  const withoutScheme = connectionString.replace(/^postgres(?:ql)?:\/\//i, "");
  if (withoutScheme === connectionString) {
    throw new Error("DATABASE_URL must be a postgresql:// connection string.");
  }
  const slash = withoutScheme.indexOf("/");
  const name = (slash === -1 ? "" : withoutScheme.slice(slash + 1)).split(/[?#]/, 1)[0];
  if (!name) throw new Error("DATABASE_URL is missing a database name.");
  return decodeURIComponent(name);
}

export function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return url;
}

export function getPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: connectionString(), max: 60 });
  return pool;
}

export async function withTx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
