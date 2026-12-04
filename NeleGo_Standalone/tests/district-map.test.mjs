import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { testDatabase } from "./support/postgres.mjs";
import { transaction } from "../backend/database.mjs";
import { seedCatalog, localStays } from "../backend/data/catalog.mjs";
import { nearby } from "../backend/services/spatial.mjs";
import { findStays, osmProperty, mergeProperties } from "../backend/services/stays/service.mjs";
import { groupMapSites } from "../frontend/src/data/mapSites.ts";

const data = (name) =>
  JSON.parse(readFileSync(new URL("../backend/data/" + name + ".json", import.meta.url)));
const snapshot = data("osm-stays");
test("all 31 district maps have multiple distinct, photographed stops with sourced stay coverage", async (t) => {
  const db = await testDatabase(t);
  const rows = await db.all("SELECT guide FROM destinations ORDER BY position");
  const groups = groupMapSites(rows.map((r) => r.guide));
  assert.equal(groups.size, 31);
  let count = 0;
  for (const [district, sites] of groups) {
    assert.ok(sites.length >= 2, district);
    assert.equal(new Set(sites.map((s) => s.coordinates.join(","))).size, sites.length, district);
    for (const site of sites) {
      count++;
      assert.ok(
        existsSync(new URL("../frontend/public" + site.guide.image, import.meta.url)),
        site.name,
      );
      assert.doesNotMatch(site.guide.imageAlt, /^Coordinate map/);
      assert.ok(site.story && site.detail && site.source.startsWith("https://"), site.name);
      const [lat, lng] = site.coordinates;
      const preview = await nearby(db, { lat, lng, kind: "stay", radiusKm: 50, limit: 3 });
      assert.equal(preview.items.length, 3, site.name);
      assert.ok(
        preview.items.every(
          (p, i, a) =>
            p.source && p.distanceKm <= 50 && (!i || p.distanceKm >= a[i - 1].distanceKm),
        ),
      );
    }
  }
  assert.equal(count, 63);
});

test("the district upgrade preserves existing edits and saved guides, including on a repeat run", async (t) => {
  const db = await testDatabase(t);
  // Recreate the previous catalog in this isolated test schema.
  await db.run("DELETE FROM catalog_releases WHERE id <> 'karnataka-31-v1'");
  await db.run(
    "DELETE FROM destinations WHERE id=ANY($1::text[])",
    data("district-sites").map((p) => p.id),
  );
  await db.run("DELETE FROM accommodations WHERE id LIKE 'osm:%'");
  await db.run("INSERT INTO saved_places VALUES ('returning','hampi',1)");
  await db.run("UPDATE destinations SET guide = guide || $1::jsonb WHERE id='mysuru-palace'", {
    intro: "Existing guide",
    image: "/images/editor.jpg",
    imageAlt: "A personal photograph",
  });
  const previous = data("attractions").find((p) => p.id === "yadgir-fort");
  await db.run("UPDATE destinations SET guide=guide || $1::jsonb WHERE id='yadgir-fort'", {
    image: previous.image,
    imageAlt: previous.imageAlt,
    tip: "Keep my update",
  });
  for (let i = 0; i < 2; i++) await transaction(db, seedCatalog);
  assert.equal(
    (await db.one("SELECT count(*)::int AS n FROM accommodations")).n,
    snapshot.length + 9,
  );
  assert.equal((await db.one("SELECT count(*)::int AS n FROM destinations")).n, 66);
  const get = async (id) => (await db.one("SELECT guide FROM destinations WHERE id=$1", id)).guide;
  assert.equal((await get("mysuru-palace")).image, "/images/editor.jpg");
  assert.equal((await get("yadgir-fort")).tip, "Keep my update");
  assert.match((await get("yadgir-fort")).image, /yadgir-fort-cover\.png$/);
  assert.equal(
    (await db.one("SELECT destination_id FROM saved_places WHERE visitor_id='returning'"))
      .destination_id,
    "hampi",
  );
});

test("Hampi stays survive a map outage and an updated OSM record only appears once", async (t) => {
  const db = await testDatabase(t);
  const center = [15.34227, 76.47575];
  const directory = await localStays(db, center, 10);
  const search = { lat: center[0], lng: center[1], radius: 10 };
  const r = await findStays(search, {
    directory,
    env: {},
    fetcher: async () => {
      throw Error("test outage");
    },
  });
  assert.equal(r.map.status, "error");
  assert.equal(r.map.snapshotDate, "2026-12-03");
  assert.ok(r.properties.length > 10);
  assert.ok(r.properties.some((p) => p.name === "Hotel Mayura Bhuvaneshwari"));
  assert.ok(
    r.properties.every(
      (p, i, a) => !p.offers.length && (!i || p.distanceKm >= a[i - 1].distanceKm),
    ),
  );
  const saved = r.properties.find((p) => p.snapshotDate);
  const live = { ...saved, name: "Updated map name", source: "OpenStreetMap", offers: [] };
  const joined = mergeProperties(directory, [live], search);
  assert.equal(joined.filter((p) => p.osmId === saved.osmId).length, 1);
  assert.equal(joined.find((p) => p.osmId === saved.osmId).name, live.name);
});

test("map snapshot has unique source links, no rates, and filters obvious non-tourist accommodation", () => {
  assert.equal(new Set(snapshot.map((p) => p.id)).size, snapshot.length);
  assert.ok(
    snapshot.every(
      (p) =>
        p.sourceUrl === "https://www.openstreetmap.org/" + p.osmId &&
        !p.rating &&
        !p.price &&
        !p.offers,
    ),
  );
  for (const name of [
    "Student Hostel",
    "Government College Hostel",
    "Cafe Coffee Day",
    "Hotel Family Restaurant",
  ]) {
    assert.equal(
      osmProperty(
        { id: 123, type: "node", lat: 15, lon: 76, tags: { name, tourism: "hotel" } },
        { lat: 15, lng: 76, radius: 10 },
      ),
      null,
    );
  }
});
