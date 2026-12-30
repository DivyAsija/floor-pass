import { Pool, type PoolClient } from "pg";
import { schema } from "./schema";

type Cache = { pool?: Pool; ready?: Promise<void> };
const globalDB = globalThis as typeof globalThis & { fpStorage?: Cache };
const state: Cache = (globalDB.fpStorage ??= {});

function connectionString() {
  return process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
}
export function configured() {
  return !!connectionString();
}

async function transact<T>(pool: Pool, work: (tx: PoolClient) => Promise<T>) {
  const tx = await pool.connect();
  try {
    await tx.query("BEGIN");
    const result = await work(tx);
    await tx.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await tx.query("ROLLBACK");
    } catch {}
    throw error;
  } finally {
    tx.release();
  }
}
async function initialize(pool: Pool) {
  // Avoid round-trips and database locks after the initial migration.
  const result = await pool.query("SELECT to_regclass('fp_images') IS NOT NULL AS done");
  if (result.rows[0].done) return;
  await transact(pool, async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(172006, 901)");
    await tx.query(schema);
  });
}
export async function getDb(): Promise<Pool> {
  const url = connectionString();
  if (!url) throw new Error("Database is not configured");
  if (!state.pool) {
    state.pool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 6000,
      connectionTimeoutMillis: 12000,
      allowExitOnIdle: true,
    });
    state.pool.on("error", () => console.warn("An idle Postgres connection closed."));
  }
  const pool = state.pool;
  state.ready ??= initialize(pool).catch((e) => {
    state.ready = undefined;
    throw e;
  });
  await state.ready;
  return pool;
}
export async function transaction<T>(work: (tx: PoolClient) => Promise<T>) {
  return transact(await getDb(), work);
}
