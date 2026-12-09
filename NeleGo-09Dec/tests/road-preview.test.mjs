import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { testDatabase } from "./support/postgres.mjs";
import { listCatalog } from "../backend/data/catalog.mjs";
import { nearby } from "../backend/services/spatial.mjs";
import { createApp } from "../backend/app.mjs";
import { groupMapSites } from "../frontend/src/data/mapSites.ts";

test("the map preview works at each attraction with no external directions service", async (t) => {
  const db = await testDatabase(t),
    { destinations } = await listCatalog(db);
  const { app } = await createApp({ database: db, env: {} });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const fetchLocal = (url) =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/routes" + url);
  const get = async (path) => {
    const r = await fetchLocal(path);
    assert.equal(r.status, 200, path);
    return r.json();
  };
  const path = ([a, b], [c, d]) =>
    "?preview=1&fromLat=" + a + "&fromLng=" + b + "&toLat=" + c + "&toLng=" + d;
  const sites = [...groupMapSites(destinations).values()].flat();
  assert.equal(sites.length, 63);
  for (const s of sites) {
    const [lat, lng] = s.coordinates;
    const { items } = await nearby(db, { lat, lng, kind: "stay", radiusKm: 100, limit: 100 });
    const stay = items.find((p) => p.distanceKm > 0.4);
    assert.ok(stay, s.name);
    const r = await get(path(s.coordinates, stay.coordinates));
    assert.equal(r.status, "ok", s.name);
    assert.equal(r.liveTraffic, false);
    assert.ok(r.distanceKm > 0 && r.durationMinutes > 0 && r.geometry.coordinates.length >= 2);
    assert.equal(r.geometry.type, "LineString");
    assert.ok(r.snapMeters.every((n) => n >= 0 && n < 7400));
  }
  const results = await get("/search?q=Mysuru&lat=12.3&lng=76.6");
  assert.ok(results.some((r) => r.name.includes("Mysuru")));
  assert.equal((await fetchLocal("/search?q=a&lat=0&lng=0")).status, 400);
  assert.equal((await fetchLocal("/background?s=0&w=0&n=90&e=180&z=18")).status, 400);
  const map = await get("/background?s=12.295&w=76.64&n=12.32&e=76.68&z=15");
  assert.ok(map.street.length > 0);
  for (const category of [
    "grocery",
    "medical",
    "medicines",
    "parking",
    "transit",
    "drinking-water",
  ]) {
    const { items } = await nearby(db, { origin: "Mysuru Palace", category, radiusKm: 10 });
    assert.ok(items.length, category);
    assert.ok(
      items.every(
        (p) =>
          p.source?.startsWith("https://www.openstreetmap.org/") &&
          p.distanceKm <= 10 &&
          p.name &&
          !p.name.includes("undefined"),
      ),
    );
  }
  const route = await get("?preview=1&from=hampi&to=badami"),
    back = await get("?preview=1&from=badami&to=hampi");
  assert.ok(route.geometry.coordinates.length > 100 && back.geometry.coordinates.length > 100);
  assert.deepEqual(route.geometry.coordinates[0], back.geometry.coordinates.at(-1));
  assert.equal((await get(path([12.3, 76.6], [12.3, 76.6]))).status, "same_point");
  assert.equal((await get(path([12.3, 74.02], [12.3, 76.6]))).status, "no_route");
});
