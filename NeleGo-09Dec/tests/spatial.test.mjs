import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testDatabase } from "./support/postgres.mjs";
import { nearby } from "../backend/services/spatial.mjs";
import { createApp } from "../backend/app.mjs";
import { createReservation } from "../backend/services/chat/quota.mjs";
import { importPoints } from "../scripts/import-pois.mjs";
import { remember, readMemory } from "../backend/services/chat/memory.mjs";
async function api(t, db, opts = {}) {
  const { app } = await createApp({ database: db, env: {}, ...opts });
  const s = app.listen(0, "127.0.0.1");
  await once(s, "listening");
  t.after(() => new Promise((resolve) => s.close(resolve)));
  return (path, options) => fetch("http://127.0.0.1:" + s.address().port + path, options);
}
test("ellipsoidal 1 km search includes the boundary, excludes the next metre and paginates deterministically", async (t) => {
  const db = await testDatabase(t);
  await db.run(
    "INSERT INTO accommodations(id,name,kind,latitude,longitude,data) SELECT 'edge-'||m,'Boundary '||m,'hotel',ST_Y(p::geometry),ST_X(p::geometry),'{}'::jsonb FROM unnest(ARRAY[999,1000,1001]) m CROSS JOIN LATERAL (SELECT ST_Project(ST_SetSRID(ST_MakePoint(76,15),4326)::geography,m::float8,0.75) AS p) calc",
  );
  const first = await nearby(db, {
    lat: 15,
    lng: 76,
    radiusKm: 1,
    kind: "stay",
    category: "hotel",
    limit: 1,
  });
  assert.deepEqual(
    first.items.map((x) => x.id),
    ["edge-999"],
  );
  assert.equal(first.hasMore, true);
  const second = await nearby(db, { lat: 15, lng: 76, radiusKm: 1, kind: "stay", offset: 1 });
  assert.deepEqual(
    second.items.map((x) => x.id),
    ["edge-1000"],
  );
  assert.equal(second.items[0].distanceKm, 1);
  assert.equal(second.hasMore, false);
  await db.run("UPDATE accommodations SET longitude=75 WHERE id='edge-999'");
  assert.deepEqual(
    (await nearby(db, { lat: 15, lng: 76, radiusKm: 1, kind: "stay" })).items.map((x) => x.id),
    ["edge-1000"],
  );
});
test("map and natural-language radius queries agree, and unknown origins or invalid units never widen results", async (t) => {
  const db = await testDatabase(t),
    request = await api(t, db);
  const get = async (p) => (await request(p)).json();
  const ask = async (message) =>
    (
      await request("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, destinationId: "coorg", useAI: true }),
      })
    ).json();
  const data = await get("/api/nearby?origin=Hampi&category=temple&radiusKm=1&limit=8");
  assert.ok(data.items.some((x) => x.name === "Virupaksha Temple"));
  const chat = await ask("Which temples are within a kilometre of Hampi?");
  assert.deepEqual(
    chat.spatial.items.map((x) => x.id),
    data.items.map((x) => x.id),
  );
  assert.equal(chat.fixedFacts, true);
  assert.equal((await ask("Which hotels are within 500 m of Hampi?")).spatial.radiusKm, 0.5);
  assert.match(
    (await ask("Find temples within 1 km of NowhereInDirectory")).text,
    /outside the mapped directory/,
  );
  for (const params of [
    "radiusKm=-4",
    "radiusKm=0",
    "radiusKm=Infinity",
    "radiusKm=501",
    "limit=100000",
    "lat=14",
    "offset=-1",
    "kind=unknown",
    "radiusKm=1&radiusKm=20",
  ])
    assert.equal((await request("/api/nearby?origin=hampi&" + params)).status, 400, params);
  assert.equal((await request("/api/nearby?origin=unknown")).status, 404);
  assert.deepEqual(
    (await get("/api/nearby?origin=hampi&q=" + encodeURIComponent("' OR 1=1 --"))).items,
    [],
  );
  assert.equal((await request("/api/routes?from=hampi&to=hampi")).status, 400);
  assert.equal(data.origin.id, "hampi");
  assert.equal((await get("/api/routes?from=hampi&to=ballari-fort~hampi")).status, "same_point");
  assert.equal((await request("/api/routes?from=hampi&to=badami")).status, 503);
});
test("concurrent cloud quota, preferences and observation limits are enforced in PostgreSQL", async (t) => {
  const db = await testDatabase(t),
    take = createReservation(db);
  assert.equal(
    (await Promise.all(Array.from({ length: 25 }, () => take("same-browser")))).filter(Boolean)
      .length,
    8,
  );
  await Promise.all([
    remember(db, "test", { preferences: { days: 3 } }),
    remember(db, "test", { preferences: { pace: "slow" } }),
  ]);
  assert.deepEqual((await readMemory(db, "test")).preferences, { days: 3, pace: "slow" });
  const request = await api(t, db);
  const header = {
    cookie: "nelego_fresh_visitor=bff3b251-24bb-4392-8872-e055ea42ab85",
    "content-type": "application/json",
  };
  const conditions = {
    method: "POST",
    headers: header,
    body: JSON.stringify({
      destinationId: "hampi",
      kind: "Litter & waste",
      message: "A sufficiently detailed observation for the guide.",
    }),
  };
  const responses = await Promise.all(
    Array.from({ length: 12 }, () => request("/api/observations", conditions)),
  );
  assert.equal(responses.filter((x) => x.status === 201).length, 5);
  assert.equal(responses.filter((x) => x.status === 429).length, 7);
});
test("regional OpenStreetMap point import supports a new category, repeat runs, and transactional rollback", async (t) => {
  const db = await testDatabase(t),
    dir = await mkdtemp(join(tmpdir(), "nelego-osm-")),
    file = join(dir, "points.geojsonseq");
  t.after(() => rm(dir, { recursive: true, force: true }));
  const initialCount = (await db.one("SELECT count(*)::int n FROM osm_places")).n;
  const make = (id, lat) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [76, lat] },
    properties: { "@type": "node", "@id": id, amenity: "cafe", name: "Fixture Café " + id },
  });
  await writeFile(
    file,
    [make(1, 15), make(2, 15.007)].map((x) => "\u001e" + JSON.stringify(x)).join("\n"),
  );
  for (let i = 0; i < 2; i++) assert.equal((await importPoints(db, file)).accepted, 2);
  const result = await nearby(db, { origin: "Fixture Café 1", radiusKm: 1, category: "cafe" });
  assert.deepEqual(
    result.items.map((x) => x.id),
    ["osm-node-2"],
  );
  const rows = Array.from({ length: 501 }, (_, i) => JSON.stringify(make(4000 + i, 15))).join("\n");
  await writeFile(file, rows + "\n{invalid");
  await assert.rejects(importPoints(db, file));
  assert.equal((await db.one("SELECT count(*)::int n FROM osm_places")).n, initialCount + 2);
});
