import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { transaction, openDatabase } from "../backend/database.mjs";
import { simplify } from "../backend/data/catalog.mjs";

// Osmium GeoJSON text sequences use one feature per line, optionally prefixed with RS.
export async function importPoints(db, path) {
  return transaction(db, async (tx) => {
    await tx.run("SELECT pg_advisory_xact_lock(186318,4)");
    await tx.run("SET LOCAL idle_in_transaction_session_timeout='10min'");
    const stream = createReadStream(path, { encoding: "utf8" });
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    try {
      let batch = [],
        read = 0,
        accepted = 0;
      async function flush() {
        if (!batch.length) return;
        await tx.run(
          "INSERT INTO osm_places(id,name,alias,category,latitude,longitude,source) SELECT DISTINCT ON (id) id,name,alias,category,latitude,longitude,source FROM jsonb_to_recordset($1::jsonb) x(id text,name text,alias text,category text,latitude float8,longitude float8,source text) ORDER BY id ON CONFLICT(id) DO UPDATE SET name=excluded.name,alias=excluded.alias,category=excluded.category,latitude=excluded.latitude,longitude=excluded.longitude,source=excluded.source,imported_at=now()",
          JSON.stringify(batch),
        );
        accepted += batch.length;
        batch = [];
      }
      for await (const raw of lines) {
        const line = raw.replace(/^\x1e/, "").trim();
        if (!line) continue;
        read++;
        if (line.length > 1024 * 1024) throw Error("Oversized feature at line " + read);
        const f = JSON.parse(line),
          p = f.properties || {};
        if (f.type !== "Feature" || f.geometry?.type !== "Point" || !p.name) continue;
        const type = p["@type"] || "node",
          id = p["@id"] ?? f.id;
        const rawType =
          p.amenity ||
          p.healthcare ||
          (p.highway === "bus_stop" ? "bus_stop" : null) ||
          p.tourism ||
          p.historic ||
          p.natural ||
          p.leisure ||
          p.railway ||
          p.public_transport ||
          p.shop;
        if (type !== "node" || !rawType || !/^\d+$/.test(String(id))) continue;
        const [lng, lat] = f.geometry.coordinates;
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          Math.abs(lat) > 90 ||
          Math.abs(lng) > 180
        )
          throw Error("Invalid coordinates at line " + read);
        const name = String(p.name).trim().slice(0, 220),
          category = [
            "grocery",
            "supermarket",
            "convenience",
            "greengrocer",
            "department_store",
            "general",
            "dairy",
          ].includes(rawType)
            ? "grocery"
            : ["doctors", "doctor", "health_centre"].includes(rawType)
              ? "clinic"
              : ["chemist", "medical_supply"].includes(rawType)
                ? "medical-store"
                : ["station", "halt"].includes(p.railway)
                  ? "rail"
                  : rawType === "place_of_worship" && ["hindu", "jain"].includes(p.religion)
                    ? "temple"
                    : String(rawType).toLowerCase().replaceAll("_", "-");
        batch.push({
          id: "osm-node-" + id,
          name,
          alias: simplify(name),
          category,
          latitude: lat,
          longitude: lng,
          source: "https://www.openstreetmap.org/node/" + id,
        });
        if (batch.length >= 500) await flush();
      }
      await flush();
      return { features: read, accepted, skipped: read - accepted };
    } finally {
      lines.close();
      stream.destroy();
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw Error("Pass the path to a regional Osmium GeoJSON sequence.");
  const db = await openDatabase();
  try {
    console.log(await importPoints(db, process.argv[2]));
  } finally {
    await db.close();
  }
}
