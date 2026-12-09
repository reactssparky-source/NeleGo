import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { openDatabase, transaction } from "../backend/database.mjs";
import { indexGuide, seedCatalog } from "../backend/data/catalog.mjs";

// Only these reviewed table and column identifiers are interpolated into SQL.
const columns = {
  districts: "id name description aliases source",
  destinations: "id district_id name region category rank position search_text guide",
  destination_types: "destination_id type",
  accommodations: "id name kind latitude longitude data",
  users: "id email display_name password_hash home_district created_at",
  sessions: "token_hash user_id expires_at",
  catalog_editors: "user_id",
  auth_throttle: "bucket count expires_at",
  saved_places: "visitor_id destination_id created_at",
  heritage_observations: "id visitor_id destination_id kind message created_at",
  chat_usage: "id visitor_id created_at",
  travel_memory: "owner context updated_at",
  current_itineraries: "owner revision preferences document updated_at",
  catalog_releases: "id installed_at",
};
export async function importSqlite(db, file) {
  const old = new DatabaseSync(resolve(file), { readOnly: true });
  try {
    old.exec("BEGIN");
    if (old.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("The SQLite integrity check failed.");
    const names = new Set(
      old
        .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .all()
        .map((x) => x.name),
    );
    if (!["saved_places", "heritage_observations", "chat_usage"].every((x) => names.has(x)))
      throw Error("This file has no recognized NeleGo schema.");
    for (const name of names)
      if (!(name in columns) && name !== "schema_migrations")
        throw Error("Unrecognized source table " + name + ". Review the source before import.");
    if (
      names.has("destinations") &&
      !["districts", "destination_types", "catalog_releases", "accommodations"].every((x) =>
        names.has(x),
      )
    )
      throw Error("Incomplete source catalog.");
    const entries = Object.entries(columns)
      .filter(([t]) => names.has(t))
      .map(([t, def]) => {
        const cols = def.split(" ");
        const declared = old
          .prepare("PRAGMA table_info(" + t + ")")
          .all()
          .map((r) => r.name);
        if (cols.length !== declared.length || !cols.every((c) => declared.includes(c)))
          throw Error("Unexpected source columns in " + t);
        return [
          t,
          cols,
          old.prepare(
            "SELECT " + cols.join(",") + " FROM " + t + " ORDER BY " + cols.slice(0, 2).join(","),
          ),
        ];
      });
    const digest = createHash("sha256");
    for (const [table, , stmt] of entries) {
      digest.update(JSON.stringify(table));
      for (const r of stmt.iterate()) digest.update(JSON.stringify(r) + "\n");
    }
    const fingerprint = digest.digest("hex");
    return await transaction(db, async (tx) => {
      await tx.run("SELECT pg_advisory_xact_lock(186318,1)");
      const done = await tx.one(
        "SELECT counts FROM sqlite_imports WHERE fingerprint=$1",
        fingerprint,
      );
      if (done) return { status: "already imported", counts: done.counts };
      for (const t of [...Object.keys(columns), "sqlite_imports", "osm_places"]) {
        if (await tx.one("SELECT 1 FROM " + t + " LIMIT 1"))
          throw Error(
            "Import requires an empty target. Create a new PostgreSQL database and import before starting NeleGo.",
          );
      }
      const counts = {};
      if (!names.has("destinations")) await seedCatalog(tx);
      for (const [t, cols, stmt] of entries) {
        const target = t === "destinations" ? [...cols, "latitude", "longitude"] : cols;
        const sql =
          "INSERT INTO " +
          t +
          "(" +
          target.join(",") +
          ") VALUES(" +
          target.map((_, i) => "$" + (i + 1)).join(",") +
          ")";
        counts[t] = 0;
        for (const row of stmt.iterate()) {
          const vals = cols.map((c) => row[c]);
          const guide = t === "destinations" ? JSON.parse(row.guide) : null;
          if (guide) vals.push(...guide.coordinates);
          await tx.query(sql, vals);
          if (guide) await indexGuide(tx, guide);
          counts[t]++;
        }
        if ((await tx.one("SELECT count(*)::int n FROM " + t)).n !== counts[t])
          throw Error("Row count mismatch for " + t);
      }
      if (
        names.has("destinations") &&
        !(await tx.one("SELECT 1 FROM catalog_releases WHERE id=$1", "karnataka-31-v1"))
      )
        throw Error("Unrecognized source catalog release.");
      if (names.has("destinations")) await seedCatalog(tx);
      await tx.run(
        "SELECT setval(pg_get_serial_sequence('chat_usage','id'),COALESCE(max(id),1),count(*)>0) FROM chat_usage",
      );
      await tx.run(
        "INSERT INTO sqlite_imports(fingerprint,counts) VALUES($1,$2)",
        fingerprint,
        counts,
      );
      return { status: "imported", counts };
    });
  } finally {
    old.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = process.argv[2];
  if (!file) throw Error("Pass the path to your existing nelego.sqlite.");
  const db = await openDatabase({ seed: false, migrate: true });
  try {
    console.log(await importSqlite(db, file));
  } finally {
    await db.close();
  }
}
