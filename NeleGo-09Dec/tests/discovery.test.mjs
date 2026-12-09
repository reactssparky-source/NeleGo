import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./support/postgres.mjs";
import { listCatalog } from "../backend/data/catalog.mjs";
import { nearby } from "../backend/services/spatial.mjs";
import { groupMapSites } from "../frontend/src/data/mapSites.ts";
import { searchIndex, suggest } from "../frontend/src/data/suggestions.ts";
import { googleDirections } from "../frontend/src/data/directions.ts";

test("the bundled Karnataka snapshot works at every site without external services", async (t) => {
  const db = await testDatabase(t);
  const { destinations } = await listCatalog(db);
  const sites = [...groupMapSites(destinations).values()].flat();
  assert.equal(sites.length, 63);
  const index = searchIndex(destinations, "all");
  assert.equal(suggest(index, "ಬೀದರ್ ಕೋಟೆ")[0].query, "Bidar Fort");
  assert.equal(suggest(index, "ಮೈಸೂರು ಅರಮನೆ")[0].query, "Mysuru Palace");
  assert.equal(suggest(index, "Bid")[0].label, "Bidar");
  for (const q of ["Bider", "Bidra", "Biddar"]) assert.equal(suggest(index, q)[0].label, "Bidar");
  assert.equal(suggest(index, "Bidar F")[0].label, "Bidar Fort");
  assert.equal(suggest(index, "Mysore")[0].label, "Mysuru");
  assert.ok(
    !suggest(searchIndex(destinations, "Coastal Karnataka"), "Bidar").some(
      (x) => x.label === "Bidar",
    ),
  );
  const positions = (await db.one("SELECT count(*)::int n FROM osm_places")).n;
  assert.ok(positions >= 21000);
  for (const s of sites) {
    const [lat, lng] = s.coordinates;
    const page = await nearby(db, { lat, lng, radiusKm: 5, excludeCenter: "true", limit: 8 });
    assert.ok(page.items.length > 0, s.name);
    assert.ok(
      page.items.every(
        (p, i) =>
          p.distanceKm <= 5 &&
          p.distanceKm > 0.001 &&
          (!i || p.distanceKm >= page.items[i - 1].distanceKm),
      ),
    );
    const nearest = page.items[0];
    const link = new URL(googleDirections(s.coordinates, nearest.coordinates));
    assert.equal(link.hostname, "www.google.com");
    assert.equal(link.searchParams.get("origin"), s.coordinates.join(","));
    assert.equal(link.searchParams.get("destination"), nearest.coordinates.join(","));
  }
  for (const category of ["restaurant", "atm", "cafe", "fuel"]) {
    const found = await nearby(db, { origin: "Mysuru Palace", category, radiusKm: 10 });
    assert.ok(found.items.length > 0, category);
    assert.ok(
      found.items.every(
        (x) => x.category === category && x.source.startsWith("https://www.openstreetmap.org/"),
      ),
    );
  }
});
