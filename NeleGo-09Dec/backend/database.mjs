import pg from "pg";
import { readFileSync, readdirSync } from "node:fs";
import { seedCatalog } from "./data/catalog.mjs";

function connection(client) {
  return {
    query: (sql, values = []) => client.query(sql, values),
    async one(sql, ...values) {
      return (await client.query(sql, values)).rows[0];
    },
    async all(sql, ...values) {
      return (await client.query(sql, values)).rows;
    },
    run: (sql, ...values) => client.query(sql, values),
  };
}
export async function transaction(db, work) {
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(connection(client));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
export const ownerLock = (tx, owner) =>
  tx.run("SELECT pg_advisory_xact_lock(hashtextextended($1,5))", owner);

export async function openDatabase({
  url = process.env.DATABASE_URL,
  schema,
  poolSize = Number(process.env.PG_POOL_MAX || 10),
  seed = true,
  migrate = process.env.DB_AUTO_MIGRATE !== "false",
} = {}) {
  if (!url || !/^postgres(?:ql)?:\/\//.test(url))
    throw Error("Set DATABASE_URL to your PostgreSQL connection URL. See README.md.");
  if (!Number.isInteger(poolSize) || poolSize < 1 || poolSize > 100)
    throw Error("PG_POOL_MAX must be 1–100.");
  if (schema && !/^nelego_test_[a-f0-9]+$/.test(schema))
    throw Error("Invalid integration test schema.");
  const pool = new pg.Pool({
    connectionString: url,
    max: poolSize,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 15000,
    idle_in_transaction_session_timeout: 30000,
    application_name: "nelego",
    ...(schema ? { options: "-c search_path=" + schema + ",public" } : {}),
  });
  pool.on("error", (e) => console.error("Idle PostgreSQL connection closed", e.code || e.name));
  const db = { ...connection(pool), pool, close: () => pool.end() };
  try {
    if (!migrate) {
      const ready = await db.one(
        "SELECT postgis_version() AS version,EXISTS(SELECT 1 FROM schema_migrations WHERE name=$1) AS ready",
        "005-report-photos.sql",
      );
      if (!ready.ready) throw Error("Run npm run db:migrate before starting the web service.");
      return db;
    }
    await transaction(db, async (tx) => {
      // Another instance may still be importing the statewide directory.
      // Extend only the migration lock wait, keeping ordinary queries bounded.
      await tx.run("SET LOCAL statement_timeout = '90s'");
      await tx.run("SELECT pg_advisory_xact_lock(186318, 1)");
      await tx.run("SET LOCAL statement_timeout = '15s'");
      await tx.run("CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public");
      await tx.run("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public");
      await tx.run(
        "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
      );
      if (!(await tx.one("SELECT 1 FROM schema_migrations WHERE name=$1", "001-postgis"))) {
        await tx.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
        await tx.run("INSERT INTO schema_migrations(name) VALUES ($1)", "001-postgis");
      }
      const dir = new URL("./migrations/", import.meta.url);
      for (const name of readdirSync(dir)
        .filter((n) => /^\d+[-\w]*\.sql$/.test(n))
        .sort()) {
        if (await tx.one("SELECT 1 FROM schema_migrations WHERE name=$1", name)) continue;
        await tx.query(readFileSync(new URL(name, dir), "utf8"));
        await tx.run("INSERT INTO schema_migrations(name) VALUES($1)", name);
      }
      if (seed) await seedCatalog(tx);
    });
    return db;
  } catch (e) {
    await pool.end();
    throw e;
  }
}
