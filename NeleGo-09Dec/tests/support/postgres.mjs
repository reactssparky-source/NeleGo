import { randomUUID } from "node:crypto";
import pg from "pg";
import { openDatabase } from "../../backend/database.mjs";
export async function isolatedSchema() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url)
    throw Error("Set TEST_DATABASE_URL to a dedicated PostgreSQL test database. See README.md.");
  const schema = "nelego_test_" + randomUUID().replaceAll("-", "");
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  await pool.query("CREATE SCHEMA " + schema);
  return {
    options: { url, schema },
    open: (extra = {}) => openDatabase({ url, schema, ...extra }),
    async close() {
      try {
        await pool.query("DROP SCHEMA " + schema + " CASCADE");
      } finally {
        await pool.end();
      }
    },
  };
}
export async function testDatabase(t, extra = {}) {
  const fixture = await isolatedSchema();
  let db;
  try {
    db = await fixture.open(extra);
  } catch (e) {
    await fixture.close();
    throw e;
  }
  t.after(async () => {
    await db.close();
    await fixture.close();
  });
  return db;
}
