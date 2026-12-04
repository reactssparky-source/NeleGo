import { isolatedSchema } from "../tests/support/postgres.mjs";
import { createApp } from "../backend/app.mjs";
import { once } from "node:events";
const schema = await isolatedSchema();
let db, server;
try {
  db = await schema.open();
  await db.run(
    "INSERT INTO osm_places(id,name,alias,category,latitude,longitude,source) SELECT 'bench-'||i,'Fixture '||i,'fixture '||i,'cafe',14+(i/400)*0.005,75+(i%400)*0.005,'test' FROM generate_series(1,100000) i",
  );
  await db.run("ANALYZE osm_places");
  const plan = await db.one(
    "EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT id FROM osm_places WHERE ST_DWithin(location,ST_SetSRID(ST_MakePoint(76,15),4326)::geography,1000)",
  );
  const { app } = await createApp({ database: db, env: {} });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url =
    "http://127.0.0.1:" +
    server.address().port +
    "/api/nearby?kind=poi&category=cafe&radiusKm=1&lat=15&lng=";
  const ms = [];
  let errors = 0;
  async function request(i, measure) {
    const start = performance.now();
    const res = await fetch(url + (76 + (i % 20) * 0.001)),
      reply = await res.json();
    if (!res.ok || !reply.items?.length) errors++;
    if (measure) ms.push(performance.now() - start);
  }
  for (let i = 0; i < 20; i++) await request(i, false);
  await Promise.all(
    Array.from({ length: 16 }, async (_, k) => {
      for (let i = 0; i < 20; i++) await request(k + i, true);
    }),
  );
  ms.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      points: 100000,
      requests: ms.length,
      concurrency: 16,
      errors,
      p50ms: +ms[159].toFixed(1),
      p95ms: +ms[303].toFixed(1),
      gistUsed: JSON.stringify(plan).includes("osm_places_location_gist"),
    }),
  );
  if (errors || !JSON.stringify(plan).includes("osm_places_location_gist")) process.exitCode = 1;
} finally {
  if (server) await new Promise((r) => server.close(r));
  if (db) await db.close();
  await schema.close();
}
