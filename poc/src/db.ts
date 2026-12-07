import pg from "pg";

pg.types.setTypeParser(20, (value) => Number(value));

export const pool = new pg.Pool({
  host: "/opt/projects/kumari_fish/poc/.pgsock",
  port: 5433,
  user: "poc",
  database: "kumari_poc",
  max: 60,
});

export type Db = pg.Pool | pg.PoolClient;

export async function withTx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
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
