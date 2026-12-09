import { testDatabase } from "./support/postgres.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createApp } from "../backend/app.mjs";
import { importSqlite } from "../scripts/import-sqlite.mjs";
import { createRouting } from "../backend/services/routing.mjs";
import { tourismTypes } from "../backend/data/catalog.mjs";
const matrixReply = (url) => {
  if (!String(url).includes("/table/")) return Response.json({ code: "NoRoute" });
  const length = new URL(url).pathname.split("/").at(-1).split(";").length;
  const values = Array.from({ length }, (_, i) =>
    Array.from({ length }, (_, j) => Math.abs(i - j) * 1000),
  );
  return Response.json({
    code: "Ok",
    distances: values,
    durations: values.map((row) => row.map((n) => n / 10)),
  });
};
async function fixture(t, opts = {}) {
  const { app, database } = await createApp({
    database: await testDatabase(t),
    routeOptions: {
      env: { ROUTING_BASE_URL: "https://routing.fixture" },
      fetcher: async (u) => matrixReply(u),
    },
    ...opts,
  });
  const s = app.listen(0, "127.0.0.1");
  await once(s, "listening");
  t.after(async () => {
    await new Promise((r) => s.close(r));
  });
  const url = "http://127.0.0.1:" + s.address().port;
  function browser() {
    const jar = new Map();
    const req = async (path, method = "GET", body, extras = {}) => {
      const r = await fetch(url + path, {
        method,
        headers: {
          Cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...extras,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      for (const cookie of r.headers.getSetCookie()) {
        const [k, v] = cookie.split(";")[0].split("=");
        if (v) jar.set(k, v);
        else jar.delete(k);
      }
      return {
        status: r.status,
        cache: r.headers.get("cache-control"),
        body:
          r.status === 204
            ? null
            : r.headers.get("content-type")?.startsWith("image/jpeg")
              ? Buffer.from(await r.arrayBuffer())
              : await r.json(),
        cookies: r.headers.getSetCookie(),
      };
    };
    return {
      req,
      jar,
      ask: async (q) =>
        (await req("/api/chat", "POST", typeof q === "string" ? { message: q } : q)).body,
    };
  }
  return { db: database, browser };
}
test("upgrades a populated legacy database transactionally and reapplies without duplicates", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nelego-upgrade-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "old.sqlite");
  const old = new DatabaseSync(file);
  old.exec(readFileSync(new URL("./fixtures/legacy.sql", import.meta.url), "utf8"));
  old.prepare("INSERT INTO saved_places VALUES(?,?,?)").run("legacy", "hampi", 1);
  old
    .prepare("INSERT INTO heritage_observations VALUES(?,?,?,?,?,?)")
    .run("old", "legacy", "hampi", "Access", "Original text", 1);
  old.close();
  const db = await testDatabase(t, { seed: false });
  for (let i = 0; i < 2; i++) {
    assert.equal((await importSqlite(db, file)).status, i ? "already imported" : "imported");
    assert.equal((await db.one("SELECT count(*)::int n FROM districts")).n, 31);
    assert.equal((await db.one("SELECT count(*)::int n FROM destinations")).n, 66);
    assert.equal(
      (await db.one("SELECT count(*)::int n FROM accommodations")).n,
      9 +
        JSON.parse(readFileSync(new URL("../backend/data/osm-stays.json", import.meta.url))).length,
    );
    assert.equal((await db.one("SELECT visitor_id FROM saved_places")).visitor_id, "legacy");
    assert.equal(
      (await db.one("SELECT message FROM heritage_observations")).message,
      "Original text",
    );
  }
});
test("every district has sourced attractions, working image files, typed and popular searches", async (t) => {
  const { browser } = await fixture(t),
    { req } = browser(),
    all = (await req("/api/districts")).body;
  assert.equal(all.total, 31);
  assert.ok(all.districts.every((d) => d.destinationCount >= 2 && d.source.startsWith("https://")));
  assert.equal((await req("/api/districts?q=ramanagara")).body.districts[0].id, "bengaluru-south");
  const d = (await req("/api/districts/mysore")).body;
  assert.ok(d.popular.length);
  assert.ok(d.destinations.every((p) => p.districtId === "mysuru"));
  for (const cat of tourismTypes) {
    const items = (await req("/api/destinations?category=" + cat)).body.destinations;
    assert.ok(items.length, cat);
    assert.ok(items.every((p) => p.types.includes(cat)));
  }
  for (const p of (await req("/api/destinations")).body.destinations) {
    assert.ok(existsSync(new URL("../frontend/public" + p.image, import.meta.url)), p.image);
    assert.ok(p.coordinates.every(Number.isFinite));
  }
  assert.equal((await req("/api/destinations?limit=0")).status, 400);
  const near = (await req("/api/destinations/mysuru/nearby?radiusKm=30")).body;
  assert.equal(near.distanceType, "straight-line");
  assert.ok(
    near.nearby.every(
      (p, i, a) => p.distanceKm <= 30 && (i === 0 || p.distanceKm >= a[i - 1].distanceKm),
    ),
  );
});
test("sessions isolate profiles and bookmarks, merge guest data, revoke on logout, enforce editor authorization", async (t) => {
  const { db, browser } = await fixture(t),
    a = browser(),
    b = browser(),
    creds = {
      displayName: "Aryan",
      email: "TRAVEL@example.test",
      password: "a long local-only passphrase",
    };
  assert.equal((await a.req("/api/auth/me")).status, 401);
  await a.req("/api/saved", "POST", { destinationId: "hampi" });
  await a.ask("Plan a day in Hampi");
  const initial = await a.req("/api/auth/register", "POST", creds);
  assert.equal(initial.status, 201);
  assert.ok(initial.cookies.some((c) => c.includes("HttpOnly") && c.includes("SameSite=Lax")));
  const row = await db.one("SELECT * FROM users");
  assert.notEqual(row.password_hash, creds.password);
  assert.ok(row.password_hash.startsWith("s1:"));
  assert.notEqual(
    (await db.one("SELECT token_hash FROM sessions")).token_hash,
    a.jar.get("nelego_fresh_session"),
  );
  assert.deepEqual((await a.req("/api/saved")).body.ids, ["hampi"]);
  assert.equal((await a.req("/api/itineraries/current")).status, 200);
  assert.deepEqual((await b.req("/api/saved")).body.ids, []);
  assert.equal((await b.req("/api/itineraries/current")).status, 404);
  assert.equal(
    (await a.req("/api/auth/me", "PATCH", { displayName: "New name", homeDistrict: "kodagu" })).body
      .user.homeDistrict,
    "kodagu",
  );
  assert.equal((await a.req("/api/auth/me", "PATCH", { role: "editor" })).status, 400);
  assert.equal(
    (await a.req("/api/admin/districts/kodagu", "PATCH", { description: "Updated test." })).status,
    403,
  );
  await db.run("INSERT INTO catalog_editors VALUES($1)", row.id);
  const p = {
    ...(await a.req("/api/destinations/badami")).body.destination,
    id: "test-cave",
    name: "Test Cave",
  };
  assert.equal((await a.req("/api/admin/destinations", "POST", p)).status, 201);
  assert.equal(
    (await a.req("/api/admin/destinations/test-cave", "PUT", { ...p, name: "Updated Cave" }))
      .status,
    200,
  );
  assert.equal((await a.req("/api/destinations?q=updated%20cave")).body.total, 1);
  assert.equal((await a.req("/api/admin/destinations/test-cave", "DELETE", {})).status, 204);
  assert.equal((await a.req("/api/admin/destinations/hampi", "DELETE", {})).status, 409);
  const token = a.jar.get("nelego_fresh_session");
  await a.req("/api/auth/logout", "POST", {});
  assert.equal(
    (await a.req("/api/auth/me", "GET", undefined, { Cookie: "nelego_fresh_session=" + token }))
      .status,
    401,
  );
  assert.deepEqual((await a.req("/api/saved")).body.ids, []);
  assert.equal(
    (await b.req("/api/auth/login", "POST", { email: creds.email, password: "wrong" })).status,
    401,
  );
  assert.equal((await b.req("/api/auth/login", "POST", creds)).status, 200);
  assert.deepEqual((await b.req("/api/saved")).body.ids, ["hampi"]);
  assert.equal((await a.req("/api/auth/register", "POST", creds)).status, 409);
  assert.equal(
    (await a.req("/api/auth/login", "POST", creds, { Origin: "https://other.invalid" })).status,
    403,
  );
});
test("verified prices alone pass INR filters, sourced resorts and homestays work offline", async (t) => {
  const { browser } = await fixture(t);
  const { req, ask } = browser();
  for (const [place, kind] of [
    ["coorg", "resort"],
    ["chikkamagaluru", "resort"],
    ["chikkamagaluru", "homestay"],
  ]) {
    const h = (
      await req(
        "/api/hotels?destination=" + place + "&kind=" + kind + "&catalogOnly=true&radius=20",
      )
    ).body;
    assert.ok(h.properties.length, place + kind);
    assert.ok(h.properties.some((p) => p.website && p.source !== "OpenStreetMap"));
    assert.ok(h.properties.every((p) => p.sourceUrl && p.offers.length === 0 && p.kind === kind));
  }
  const h = (await req("/api/accommodations?destinationId=badami&maxPrice=2000&catalogOnly=true"))
    .body;
  assert.deepEqual(h.properties, []);
  assert.equal((await req("/api/hotels?destinationId=badami&minPrice=50&maxPrice=10")).status, 400);
  const s = await ask("Find resorts near Coorg with parking");
  assert.equal(s.lodging.properties[0].name, "Club Mahindra Madikeri");
  assert.deepEqual(s.lodging.properties[0].offers, []);
});
test("a road uses valid provider geometry, correct coordinate order and explicit outage states", async () => {
  const a = { id: "a", coordinates: [15.33, 76.46] },
    b = { id: "b", coordinates: [15.91, 75.68] };
  let count = 0;
  const road = createRouting({
    env: { ROUTING_BASE_URL: "https://routing.fixture" },
    fetcher: async (url) => {
      count++;
      assert.match(url, /76.46,15.33;75.68,15.91/);
      return Response.json({
        code: "Ok",
        routes: [
          {
            distance: 155000,
            duration: 10800,
            geometry: {
              type: "LineString",
              coordinates: [
                [76.46, 15.33],
                [75.68, 15.91],
              ],
            },
          },
        ],
      });
    },
  });
  const r = await road(a, b);
  assert.equal(r.durationMinutes, 180);
  assert.equal(r.distanceKm, 155);
  assert.equal(r.liveTraffic, false);
  await road(a, b);
  assert.equal(count, 1);
  const fail = createRouting({
    env: { ROUTING_BASE_URL: "https://routing.fixture" },
    fetcher: async () => {
      throw Error();
    },
  });
  const f = await fail(a, b);
  assert.equal(f.status, "unavailable");
  assert.equal(f.durationMinutes, null);
  assert.ok(f.straightLineKm > 0);
  const closed = createRouting({ env: { NODE_ENV: "production" } });
  assert.equal((await closed(a, b)).status, "unconfigured");
});
test("compound chat grounds nearby places, lodging, budget, edits and cross-district day plans", async (t) => {
  const { browser } = await fixture(t),
    { ask, req } = browser();
  const q = await ask(
    "Plan a three-day trip to Hampi, suggest nearby historical places and recommend affordable accommodation.",
  );
  for (const s of ["itinerary", "nearby", "accommodation", "budget"])
    assert.ok(q.intents.includes(s));
  assert.ok(q.lodging.properties.some((s) => s.name.includes("Bhuvaneshwari")));
  assert.ok(q.recommendations.every((r) => r.straightLineKm >= 0));
  assert.equal(q.itinerary.days, 3);
  const changed = await ask("Replace the second destination");
  assert.equal(changed.revision, 2, changed.text);
  assert.equal(changed.itinerary.base.id, "hampi");
  assert.notDeepEqual(changed.itinerary.schedule, q.itinerary.schedule);
  const reduced = await ask("Reduce the trip to two days.");
  assert.equal(reduced.itinerary.days, 2);
  const multi = await ask(
    "Plan a seven-day Karnataka trip covering Mysuru, Kodagu, Hassan and Chikkamagaluru.",
  );
  assert.equal(new Set(multi.itinerary.districtOrder).size, 4);
  assert.equal(multi.itinerary.schedule.length, 7);
  assert.ok(
    multi.itinerary.schedule.every(
      (d) =>
        d.activities.morning &&
        d.activities.afternoon &&
        d.activities.evening &&
        d.accommodationArea,
    ),
  );
  assert.ok(multi.itinerary.schedule.some((d) => d.legs.some((l) => l.roadDistanceKm !== null)));
  assert.equal(
    (
      await req("/api/itineraries/current", "PATCH", {
        revision: 1,
        operation: { action: "duration", days: 3 },
      })
    ).status,
    409,
  );
  const current = await req("/api/itineraries/current");
  assert.deepEqual(current.body.districtOrder, multi.itinerary.districtOrder);
  assert.equal(
    (await req("/api/itineraries", "POST", { days: 3, startDate: "2026-02-31" })).status,
    400,
  );
  const seasonal = await ask("What is the best season to visit Jog Falls?");
  assert.equal(seasonal.destinationId, "jog-falls");
  assert.match(seasonal.text, /rains/);
  const compare = await ask("Compare Hampi and Badami");
  assert.equal(compare.comparison.length, 2);
  assert.equal((await ask("Which is better for a weekend trip?")).comparison.length, 2);
  await req("/api/chat/context", "DELETE", {});
  assert.equal((await req("/api/itineraries/current")).status, 404);
  assert.deepEqual((await req("/api/chat/context")).body.preferences, {});
});
test("saved preferences guide recommendations and real operator records enrich comparisons", async (t) => {
  const { browser } = await fixture(t),
    { ask, req } = browser();
  assert.equal(
    (
      await req("/api/chat/preferences", "PATCH", {
        preferredDistrict: "kodagu",
        style: "family",
        accommodation: "resort",
        interests: ["waterfall"],
      })
    ).status,
    200,
  );
  const a = await ask("Suggest places");
  assert.ok(a.recommendations.length);
  assert.ok(a.recommendations.every((r) => r.district === "Kodagu"));
  assert.ok(a.recommendations.some((r) => r.reasons.some((s) => s.includes("resort"))));
  const origin = await ask("I have ₹5,000 and two days. Suggest places near Bengaluru.");
  assert.equal(origin.budget.totalINR, 5000);
  assert.equal(origin.budget.targetPerPersonPerDayINR, 2500);
  assert.ok(origin.recommendations.every((p) => p.straightLineKm !== null));
});
test("Groq can reorder validated DB stops, invented IDs fall back, credentials stay server-side", async (t) => {
  let invalid = false;
  const { browser } = await fixture(t, {
    chatOptions: {
      env: { GROQ_API_KEY: "test-placeholder" },
      fetcher: async (url, init) => {
        assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
        const payload = JSON.parse(init.body);
        assert.equal(init.headers.Authorization, "Bearer test-placeholder");
        const ctxt = JSON.parse(payload.messages[1].content),
          reply = ctxt.stops
            ? { dayStops: invalid ? [["unknown"], []] : [["s0"], ["s1"]] }
            : { passages: ["answer"] };
        return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
      },
    },
  });
  const { req, ask } = browser(),
    body = { destinationId: "hampi", days: 2, useAI: true };
  const good = (await req("/api/itineraries", "POST", body)).body;
  assert.equal(good.mode, "groq");
  assert.ok(good.schedule[1].stops[0].source);
  invalid = true;
  const bad = (await req("/api/itineraries", "POST", body)).body;
  assert.equal(bad.mode, "guide");
  assert.doesNotMatch(JSON.stringify(bad), /unknown|test-placeholder/);
  const chat = await ask({ message: "History of Hampi", provider: "groq" });
  assert.equal(chat.mode, "groq");
  assert.doesNotMatch(JSON.stringify(chat), /test-placeholder/);
});
test("itinerary edits preserve dates and owners and distinguish a new conversation from forgetting the trip", async (t) => {
  const { browser } = await fixture(t),
    a = browser(),
    b = browser(),
    { ask, req } = a;
  let trip = (
    await req("/api/itineraries", "POST", {
      days: 1,
      destinationId: "mysuru",
      startDate: "2027-02-04",
      pace: "slow",
      budgetINR: 8000,
    })
  ).body;
  assert.equal(trip.schedule[0].date, "2027-02-04");
  const first = trip.schedule[0].stops[0].id;
  let add = await ask("Add nearby attractions");
  assert.equal(add.itinerary.days, 1);
  assert.equal(add.itinerary.schedule[0].stops[0].id, first);
  assert.ok(add.itinerary.schedule[0].optionalStops.length);
  let o = await ask("Change the starting location");
  assert.match(o.text, /which mapped place/i);
  o = await ask("Bengaluru");
  assert.equal(o.itinerary.overview.startingLocation.id, "lalbagh-botanical-garden");
  let people = await ask("Four of us");
  assert.equal(people.itinerary.partySize, 4);
  assert.equal(people.itinerary.overview.perPersonPerDayTargetINR, 2000);
  const conflict = await req("/api/chat", "POST", {
    message: "Make the itinerary cheaper",
    tripRevision: 1,
  });
  assert.equal(conflict.status, 409);
  await req("/api/chat/context?scope=conversation", "DELETE", {});
  assert.equal((await req("/api/itineraries/current")).status, 200);
  assert.equal((await b.req("/api/itineraries/current")).status, 404);
  await req("/api/chat/context", "DELETE", {});
  assert.equal((await req("/api/itineraries/current")).status, 404);
});
test("season, geography and statewide facility queries return appropriately scoped evidence", async (t) => {
  const { ask } = (await fixture(t)).browser();
  const near = await ask("I want to explore waterfalls near Bengaluru.");
  assert.ok(near.recommendations.length);
  assert.ok(
    near.recommendations.every(
      (r) => r.category === "Waterfalls" && Number.isFinite(r.straightLineKm),
    ),
  );
  const stay = await ask("Which hotels have parking facilities?");
  assert.ok(stay.lodging.properties.some((p) => p.id === "directory:mayura-badami"));
  assert.ok(
    stay.lodging.properties.every((p) => p.distanceKm === null && p.facilities.includes("Parking")),
  );
  const road = await ask("Suggest a five-day Karnataka road trip");
  assert.ok(road.itinerary.districtOrder.length >= 2);
  assert.equal(road.itinerary.schedule.length, 5);
});
test("production requires HTTPS configuration and sets secure session cookies; unsuccessful logins are throttled", async (t) => {
  await assert.rejects(() => createApp({ env: { NODE_ENV: "production" } }), /PUBLIC_ORIGIN/);
  const { browser } = await fixture(t, {
    env: { NODE_ENV: "production", PUBLIC_ORIGIN: "https://travel.example.org" },
  });
  const a = browser(),
    body = {
      email: "rate@example.test",
      displayName: "Traveller",
      password: "a long rate-test password",
    };
  const r = await a.req("/api/auth/register", "POST", body, {
    Origin: "https://travel.example.org",
  });
  assert.equal(r.status, 201);
  assert.ok(r.cookies.every((s) => s.includes("Secure") && s.includes("HttpOnly")));
  for (let i = 0; i < 12; i++)
    assert.equal(
      (await a.req("/api/auth/login", "POST", { email: body.email, password: "incorrect" })).status,
      401,
    );
  assert.equal(
    (await a.req("/api/auth/login", "POST", { email: body.email, password: "incorrect" })).status,
    429,
  );
});
test("conservation reports are private, track all six issues and preserve editor follow-ups", async (t) => {
  const { db, browser } = await fixture(t);
  const guest = browser(),
    other = browser(),
    editor = browser();
  const topics = [
    "Structural damage or cracks",
    "Vandalism or graffiti",
    "Garbage accumulation",
    "Environmental deterioration",
    "Suspected illegal encroachment",
    "Damage to sculptures or inscriptions",
  ];
  const report = {
    kind: topics[0],
    destinationId: "mysuru-palace",
    location: "East courtyard",
    message: "Test record only. No actual condition is asserted.",
    observedOn: "2026-01-01",
  };
  const path = "/api/observations";
  for (const date of ["2025-02-30", "2999-01-01"])
    assert.equal((await guest.req(path, "POST", { ...report, observedOn: date })).status, 400);
  for (const [i, kind] of topics.entries())
    assert.equal(
      (await (i === 5 ? other : guest).req(path, "POST", { ...report, kind })).status,
      201,
    );
  const mine = (await guest.req(path + "/log")).body.reports;
  assert.equal(mine.length, 5);
  assert.equal(mine[0].location, report.location);
  assert.equal(mine[0].observedOn, report.observedOn);
  assert.equal((await other.req(path + "/log")).body.reports.length, 1);
  assert.equal((await other.req(path + "/log?scope=queue")).status, 403);
  const change = { revision: 0, status: "reviewing", note: "Checking site details." };
  const target = path + "/" + mine[0].id;
  assert.equal((await guest.req(target, "PATCH", change)).status, 403);
  assert.equal(
    (
      await editor.req("/api/auth/register", "POST", {
        displayName: "Editor",
        email: "case@example.test",
        password: "this is a test password",
      })
    ).status,
    201,
  );
  await db.run("INSERT INTO catalog_editors SELECT id FROM users WHERE email='case@example.test'");
  assert.equal((await editor.req(path + "/log?scope=queue")).body.reports.length, 6);
  assert.equal((await editor.req(target, "PATCH", change)).status, 200);
  assert.equal((await editor.req(target, "PATCH", change)).status, 409);
  assert.equal(
    (
      await editor.req(target, "PATCH", {
        ...change,
        revision: 1,
        status: "follow_up",
        note: "Requested an additional site visit.",
      })
    ).status,
    200,
  );
  const result = (await guest.req(path + "/log?status=follow_up")).body.reports;
  assert.equal(result.length, 1);
  assert.equal(result[0].history.length, 2);
  assert.equal(result[0].history[1].note, change.note);
});
test("all guide paragraphs, replacement images, heritage filters and source links are available", async (t) => {
  const { browser } = await fixture(t),
    { req } = browser();
  const all = (await req("/api/destinations")).body.destinations;
  assert.equal(all.length, 66);
  assert.equal(new Set(all.map((g) => g.intro)).size, 66);
  assert.ok(all.every((g) => g.intro.split(/\s+/).length >= 32 && !g.intro.includes("\n")));
  for (const id of ["mysuru-palace", "siddheshvara-temple-haveri", "yadgir-fort"])
    assert.ok(all.find((g) => g.id === id).image.includes(id + "-cover."));
  const entries = (await req("/api/heritage")).body.entries;
  assert.equal(new Set(entries.map((e) => e.category)).size, 7);
  assert.ok(
    entries.every((e) => all.some((p) => p.id === e.guideId) && e.source.startsWith("https://")),
  );
  assert.equal(
    (await req("/api/heritage?q=siri&category=Oral%20heritage")).body.entries[0].id,
    "siri",
  );
  assert.equal((await req("/api/heritage?q=xyzxyz")).body.entries.length, 0);
});
test("directions work between exact site coordinates, recorded stays and map-only stays in either order", async (t) => {
  const calls = [];
  const { browser } = await fixture(t, {
    routeOptions: {
      env: { ROUTING_BASE_URL: "https://routing.fixture" },
      fetcher: async (url) => {
        calls.push(url);
        return Response.json({
          code: "Ok",
          routes: [
            {
              distance: 2300,
              duration: 680,
              geometry: {
                type: "LineString",
                coordinates: [
                  [76.47575, 15.34227],
                  [76.474212, 15.310934],
                ],
              },
            },
          ],
        });
      },
    },
  });
  const { req } = browser();
  const q = "/api/routes?fromLat=15.34227&fromLng=76.47575&toLat=15.310934&toLng=76.474212";
  const r = await req(q);
  assert.equal(r.status, 200);
  assert.equal(r.body.distanceKm, 2.3);
  assert.match(calls[0], /76\.47575,15\.34227;76\.474212,15\.310934/);
  const stay = (await req("/api/nearby?kind=stay&origin=hampi&radiusKm=5&limit=1")).body.items[0];
  const id = encodeURIComponent(stay.id);
  for (const query of [
    "from=hampi&to=" + id,
    "from=" + id + "&to=mysuru-palace",
    "from=bidar-fort&to=mahmud-gawan-madrasa",
  ]) {
    assert.equal((await req("/api/routes?" + query)).body.status, "ok");
  }
  assert.equal((await req(q + "&to=hampi")).status, 400);
  assert.equal((await req("/api/routes?from=hampi&toLat=10&toLng=74")).status, 400);
});
test("photo evidence is re-encoded and visible only to its owner and authorised editors", async (t) => {
  const { browser, db } = await fixture(t);
  const owner = browser(),
    stranger = browser(),
    editor = browser();
  const sharp = (await import("sharp")).default;
  const original = await sharp(
    readFileSync(new URL("../frontend/public/images/archive/vittala-1856.jpg", import.meta.url)),
  )
    .withMetadata()
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(original).metadata()).exif);
  const report = {
    kind: "Vandalism or graffiti",
    message: "Test photograph only. No actual damage reported.",
    destinationId: "hampi",
  };
  const path = "/api/observations";
  for (const bad of [
    "data:image/svg+xml;base64,AAA=",
    "data:image/jpeg;base64,/9j/AAAA",
    false,
    "data:image/jpeg;base64," + "a".repeat(2796235),
  ]) {
    assert.equal((await owner.req(path, "POST", { ...report, photo: bad })).status, 400);
  }
  assert.equal((await owner.req(path + "/log")).body.reports.length, 0);
  const saved = await owner.req(path, "POST", {
    ...report,
    photo: "data:image/jpeg;base64," + original.toString("base64"),
  });
  assert.equal(saved.status, 201);
  const url = path + "/" + saved.body.id + "/photo";
  const list = (await owner.req(path + "/log")).body.reports;
  assert.equal(list[0].hasPhoto, true);
  assert.equal(list[0].image, undefined);
  const stored = await owner.req(url);
  assert.equal(stored.status, 200);
  assert.ok(stored.cache.includes("no-store"));
  const meta = await sharp(stored.body).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.exif, undefined);
  assert.equal((await stranger.req(url)).status, 404);
  assert.equal((await stranger.req("/api/admin/summary")).status, 401);
  assert.equal(
    (
      await editor.req("/api/auth/register", "POST", {
        displayName: "Case editor",
        email: "desk@example.test",
        password: "test account phrase only",
      })
    ).status,
    201,
  );
  assert.equal((await editor.req("/api/admin/summary")).status, 403);
  assert.equal((await editor.req(url)).status, 404);
  await db.run("INSERT INTO catalog_editors SELECT id FROM users WHERE email='desk@example.test'");
  assert.equal((await editor.req("/api/auth/session")).body.editor, true);
  assert.equal((await editor.req("/api/admin/summary")).body.photos, 1);
  assert.deepEqual((await editor.req(url)).body, stored.body);
  const update = "/api/admin/guides/hampi/visit",
    previous = (await db.one("SELECT guide FROM destinations WHERE id='hampi'")).guide.statusNote;
  const patch = { previous, note: "Testing a verified change to the visitor note." };
  assert.equal((await owner.req(update, "PATCH", patch)).status, 401);
  assert.equal((await editor.req(update, "PATCH", patch)).status, 200);
  assert.equal((await editor.req(update, "PATCH", patch)).status, 409);
  await db.run("DELETE FROM catalog_editors");
  assert.equal((await editor.req(url)).status, 404);
  assert.equal((await editor.req(update, "PATCH", patch)).status, 403);
  await db.run("DELETE FROM heritage_observations WHERE id=$1", saved.body.id);
  assert.equal((await db.one("SELECT COUNT(*)::int n FROM observation_photos")).n, 0);
});
