import { isolatedSchema } from "./support/postgres.mjs";
/** Integration tests use temporary databases, never your real saved places. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createApp } from "../backend/app.mjs";

async function openTestServer(databaseOptions) {
  const { app, database } = await createApp({ databaseOptions });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    database,
    close: () =>
      new Promise((resolve) =>
        server.close(async () => {
          await database.close();
          resolve();
        }),
      ),
  };
}

function browserClient(getServer) {
  let cookie = "";
  return async function request(path, { method = "GET", body, headers = {}, rawBody } = {}) {
    const response = await fetch(getServer().base + path, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const newCookie = response.headers.get("set-cookie");
    if (newCookie) cookie = newCookie.split(";")[0];
    return { status: response.status, data: await response.json() };
  };
}

async function fixture(context) {
  const schema = await isolatedSchema(),
    databaseOptions = schema.options;
  let server = await openTestServer(databaseOptions);
  context.after(async () => {
    await server.close();
    await schema.close();
  });
  return {
    client: () => browserClient(() => server),
    get database() {
      return server.database;
    },
    restart: async () => {
      await server.close();
      server = await openTestServer(databaseOptions);
    },
  };
}

test("catalog search supports aliases, Kannada, category and region combinations", async (context) => {
  const app = await fixture(context);
  const request = app.client();
  assert.equal((await request("/api/destinations")).data.total, 66);
  assert.deepEqual(
    (await request("/api/destinations?q=coffee")).data.destinations.map((d) => d.id),
    ["coorg", "chikkamagaluru"],
  );
  assert.equal((await request("/api/destinations?q=mysore")).data.destinations[0].id, "mysuru");
  assert.equal(
    (await request(`/api/destinations?q=${encodeURIComponent("ಕೊಡಗು")}`)).data.destinations[0].id,
    "coorg",
  );
  assert.ok((await request("/api/destinations?category=heritage")).data.total > 5);
  assert.equal(
    (await request(`/api/destinations?region=${encodeURIComponent("Coastal Karnataka")}`)).data
      .destinations[0].id,
    "gokarna",
  );
  assert.equal((await request("/api/destinations?q=hampi&category=coast")).data.total, 0);
  assert.equal((await request("/api/destinations?q=Atlantis")).data.total, 0);
  assert.equal((await request("/api/destinations/hampi")).data.destination.name, "Hampi");
  assert.equal((await request("/api/destinations/missing")).status, 404);
  assert.equal((await request("/api/missing")).status, 404);
});

test("saved places survive restart, reject duplicates and stay separate between browsers", async (context) => {
  const app = await fixture(context);
  const visitor = app.client();
  const anotherVisitor = app.client();
  assert.deepEqual((await visitor("/api/saved")).data.ids, []);
  await visitor("/api/saved", { method: "POST", body: { destinationId: "hampi" } });
  await visitor("/api/saved", { method: "POST", body: { destinationId: "hampi" } });
  assert.deepEqual((await visitor("/api/saved")).data.ids, ["hampi"]);
  assert.deepEqual((await anotherVisitor("/api/saved")).data.ids, []);
  await app.restart();
  assert.deepEqual((await visitor("/api/saved")).data.ids, ["hampi"]);
  await visitor("/api/saved", { method: "DELETE", body: { destinationId: "hampi" } });
  assert.deepEqual((await visitor("/api/saved")).data.ids, []);
});

test("write routes reject invalid destinations, cross-site writes and malformed JSON", async (context) => {
  const app = await fixture(context);
  const request = app.client();
  assert.equal(
    (await request("/api/saved", { method: "POST", body: { destinationId: "missing" } })).status,
    400,
  );
  assert.equal(
    (await request("/api/saved", { method: "DELETE", body: { destinationId: {} } })).status,
    400,
  );
  assert.equal(
    (
      await request("/api/saved", {
        method: "POST",
        body: { destinationId: "hampi" },
        headers: { "Sec-Fetch-Site": "cross-site" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/api/saved", {
        method: "POST",
        rawBody: "invalid",
        headers: { "Content-Type": "application/json" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/api/saved", {
        method: "POST",
        rawBody: "plain text",
        headers: { "Content-Type": "text/plain" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/api/saved", {
        method: "POST",
        body: { destinationId: "hampi", padding: "x".repeat(20000) },
      })
    ).status,
    413,
  );
});

test("an observation is validated, saved and acknowledged without a public listing", async (context) => {
  const app = await fixture(context);
  const request = app.client();
  const observation = {
    destinationId: "hampi",
    kind: "Accessibility information",
    message: "Test record: the marked route has several uneven steps.",
  };
  const result = await request("/api/observations", { method: "POST", body: observation });
  assert.equal(result.status, 201);
  assert.equal(result.data.status, "received");
  assert.match(result.data.id, /^[a-f0-9-]{36}$/);
  const row = await app.database.one(
    "SELECT message FROM heritage_observations WHERE id=$1",
    result.data.id,
  );
  assert.equal(row.message, observation.message);
  assert.equal(
    (
      await request("/api/observations", {
        method: "POST",
        body: { ...observation, message: "short" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/api/observations", {
        method: "POST",
        body: { ...observation, kind: "unknown" },
      })
    ).status,
    400,
  );
  assert.equal((await request("/api/observations")).status, 404);
});

test("observations are limited to five per visitor per hour", async (context) => {
  const app = await fixture(context);
  const request = app.client();
  const observation = {
    destinationId: "belur",
    kind: "A local story or correction",
    message: "Test record only: please verify this editorial detail.",
  };
  for (let count = 0; count < 5; count++) {
    assert.equal(
      (await request("/api/observations", { method: "POST", body: observation })).status,
      201,
    );
  }
  assert.equal(
    (await request("/api/observations", { method: "POST", body: observation })).status,
    429,
  );
  assert.equal(
    (await app.client()("/api/observations", { method: "POST", body: observation })).status,
    201,
  );
});
