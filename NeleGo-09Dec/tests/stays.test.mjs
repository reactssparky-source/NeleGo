import { testDatabase } from "./support/postgres.mjs";
/** Deterministic API contract tests. Fixtures below are never sent to visitors. */
import test from "node:test";
import assert from "node:assert/strict";
import {
  readSearch,
  osmProperty,
  mergeProperties,
  findStays,
  distanceKm,
} from "../backend/services/stays/service.mjs";
import { validateFeed } from "../backend/services/stays/providers/partner-feed.mjs";
import { searchBooking } from "../backend/services/stays/providers/booking.mjs";
import { createApp } from "../backend/app.mjs";
const now = Date.parse("2026-11-09T10:00:00Z");
const params = () =>
  new URLSearchParams({
    lat: "15.335",
    lng: "76.46",
    checkin: "2026-11-15",
    checkout: "2026-11-17",
    adults: "2",
    rooms: "1",
    radius: "10",
  });
const search = readSearch(params(), new Date(now));
const element = (id, name, lat = 15.3351, lon = 76.46, tourism = "hotel") => ({
  type: "node",
  id,
  lat,
  lon,
  tags: { name, tourism, stars: "5", website: "javascript:alert(1)" },
});
const offer = (provider = "booking") => ({
  provider,
  total: 3500,
  currency: "INR",
  taxes: "included",
  url: `https://www.${provider === "booking" ? "booking.com" : provider === "airbnb" ? "airbnb.com" : "goibibo.com"}/hotel/test`,
  checkedAt: new Date(now).toISOString(),
  rating: { score: 4.7, scale: 5, count: 83 },
  room: "Double room",
  cancellation: "Non-refundable",
  meals: "Breakfast included",
});
const feed = () => ({
  search,
  providers: [{ id: "booking", status: "ok" }],
  properties: [
    {
      id: "test",
      name: "Test Garden Stay",
      coordinates: [15.3351, 76.46],
      kind: "hotel",
      offers: [offer()],
    },
  ],
});

test("stay searches reject invalid dates, coordinates, occupancy and unbounded radii", () => {
  assert.equal(search.nights, 2);
  for (const [key, value] of [
    ["lat", "0"],
    ["lng", "Infinity"],
    ["radius", "100"],
    ["checkin", "2026-02-30"],
    ["checkout", "2026-11-14"],
    ["rooms", "3"],
    ["adults", "9"],
  ]) {
    const p = params();
    p.set(key, value);
    assert.throws(() => readSearch(p, new Date(now)));
  }
});
test("OSM discovery keeps real provenance and distance without turning hotel stars into reviews", () => {
  const p = osmProperty(element(1, "Test Garden Stay"), search);
  assert.equal(p.kind, "hotel");
  assert.equal(p.sourceUrl, "https://www.openstreetmap.org/node/1");
  assert.equal(p.offers.length, 0);
  assert.equal(p.website, null);
  assert.ok(p.distanceKm < 0.1);
  assert.equal(osmProperty(element(2, "Far away", 12, 77), search), null);
  assert.equal(
    osmProperty(element(3, "Coffee Homestay", 15.335, 76.46, "guest_house"), search).kind,
    "homestay",
  );
  assert.equal(
    osmProperty(element(4, "Friendly PG", 15.335, 76.46, "guest_house"), search).kind,
    "pg",
  );
});
test("partner quotes require exact dates/occupancy/INR, current timestamps and safe provider URLs", () => {
  const valid = validateFeed(feed(), search, now);
  assert.equal(valid.properties[0].offers[0].rating.scale, 5);
  const mismatch = feed();
  mismatch.search = { ...search, rooms: 2 };
  assert.throws(() => validateFeed(mismatch, search, now));
  for (const change of [
    { checkedAt: "2026-11-08T00:00:00Z" },
    { currency: "USD" },
    { url: "https://booking.com.evil.example/hotel/" },
    { total: -1 },
    { total: "3500" },
  ]) {
    const f = feed();
    Object.assign(f.properties[0].offers[0], change);
    assert.equal(validateFeed(f, search, now).properties.length, 0);
  }
  const badRating = feed();
  badRating.properties[0].offers[0].rating.score = 11;
  assert.equal(validateFeed(badRating, search, now).properties[0].offers[0].rating, null);
});
test("cross-site offers join only an unambiguous name+position or mapped OSM ID", () => {
  const p = osmProperty(element(1, "Test Garden Stay"), search);
  const incoming = validateFeed(feed(), search, now).properties;
  assert.equal(mergeProperties([p], incoming, search).length, 1);
  assert.equal(mergeProperties([p], incoming, search)[0].offers.length, 1);
  const distant = { ...incoming[0], coordinates: [15.34, 76.46] };
  assert.equal(mergeProperties([p], [distant], search).length, 2);
  const duplicate = { ...p, id: "osm:way/2" };
  assert.equal(mergeProperties([p, duplicate], incoming, search).length, 3);
  assert.ok(distanceKm([15, 76], [15, 76]) === 0);
});
test("Booking adapter is disabled without approved access and normalizes a strictly matched live quote", async () => {
  let calls = 0;
  assert.equal(
    (
      await searchBooking(
        search,
        [],
        {},
        async () => {
          calls++;
        },
        now,
      )
    ).status,
    "not_connected",
  );
  assert.equal(calls, 0);
  const mapped = osmProperty(element(10, "Test Garden Stay"), search);
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(options.headers.Authorization, "Bearer test-server-only");
    if (url.endsWith("/search")) {
      assert.equal(body.currency, "INR");
      assert.equal(body.guests.number_of_adults, 2);
      return Response.json({
        data: [
          {
            id: 77,
            currency: { booker: "INR" },
            price: { total: { booker_currency: 4000 }, extra_charges: { conditional: [] } },
            url: "https://www.booking.com/hotel/in/test.html",
            products: [],
          },
        ],
      });
    }
    return Response.json({
      data: [
        {
          id: 77,
          name: { "en-gb": "Test Garden Stay" },
          location: { coordinates: { latitude: 15.3351, longitude: 76.46 } },
          rating: { review_score: 8.8, number_of_reviews: 12 },
        },
      ],
    });
  };
  const env = {
    BOOKING_API_TOKEN: "test-server-only",
    BOOKING_AFFILIATE_ID: "123",
    BOOKING_COMPARISON_APPROVED: "true",
    BOOKING_REVIEW_SCORES_APPROVED: "true",
  };
  const r = await searchBooking(search, [mapped], env, fetcher, now);
  assert.equal(r.status, "ok");
  assert.equal(r.properties[0].offers[0].total, 4000);
  assert.equal(r.properties[0].offers[0].rating.scale, 10);
});
test("an upstream outage leaves other real listings and quotes usable; no credentials reach the response", async () => {
  const s = { ...search, lat: 15.336, label: "Outage test" };
  const response = await findStays(s, {
    now,
    env: {},
    fetcher: async () => {
      throw new Error("Unavailable");
    },
  });
  assert.equal(response.map.status, "error");
  assert.equal(response.properties.length, 0);
  assert.equal(
    response.providers.every((p) => p.status === "not_connected"),
    true,
  );
  assert.ok(response.warnings.length);
  assert.equal(JSON.stringify(response).includes("TOKEN"), false);
});
test("GET /api/stays validates input and returns nearest-first listings with providers explicitly unconnected", async (t) => {
  const fetcher = async () =>
    Response.json({
      elements: [
        element(101, "Test Farther Hotel", 15.338, 76.46),
        element(102, "Test Nearer Hotel", 15.3352, 76.46),
      ],
    });
  const { app, database } = await createApp({
    database: await testDatabase(t),
    staysOptions: { fetcher, env: {} },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(base + "/api/stays?lat=0")).status, 400);
    const p = params();
    p.set("checkin", new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    p.set("checkout", new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    p.set("lat", "15.33502");
    const r = await fetch(base + "/api/stays?" + p);
    assert.equal(r.status, 200);
    const d = await r.json();
    for (const id of ["node/101", "node/102"]) {
      assert.equal(
        d.properties.filter((p) => p.osmId === id && p.source === "OpenStreetMap").length,
        1,
      );
    }
    assert.ok(d.properties.some((p) => p.snapshotDate));
    assert.ok(d.properties.some((p) => p.source === "KSTDC"));
    assert.equal(d.properties[0].name, "Test Nearer Hotel");
    assert.equal(
      d.providers.every((p) => p.status === "not_connected"),
      true,
    );
    assert.equal(d.properties[0].offers.length, 0);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
