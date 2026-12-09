import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { join } from "node:path";
import { configure, availablePort } from "../scripts/setup-local.mjs";
async function empty(t) {
  const dir = await mkdtemp(join(tmpdir(), "NeleGo standalone "));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
test("new standalone copies get independent database identities", async (t) => {
  const a = await configure(await empty(t)),
    b = await configure(await empty(t));
  assert.notEqual(a.COMPOSE_PROJECT_NAME, b.COMPOSE_PROJECT_NAME);
  assert.notEqual(a.POSTGRES_PASSWORD, b.POSTGRES_PASSWORD);
  assert.notEqual(a.POSTGRES_PORT, "5432");
  assert.ok(a.DATABASE_URL.endsWith("/nelego"));
});
test("starting again preserves this folder's exact settings", async (t) => {
  const dir = await empty(t),
    a = await configure(dir);
  const file = join(dir, ".env");
  const before = await readFile(file, "utf8");
  assert.deepEqual(await configure(dir), a);
  assert.equal(await readFile(file, "utf8"), before);
});
test("refuses to import or replace another project's environment", async (t) => {
  const dir = await empty(t),
    file = join(dir, ".env"),
    before = "DATABASE_URL=postgres://127.0.0.1/old";
  await writeFile(file, before);
  await assert.rejects(() => configure(dir), /empty folder/);
  assert.equal(await readFile(file, "utf8"), before);
});
test("a running server keeps its port", async (t) => {
  const server = createServer();
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => server.close());
  const { port } = server.address();
  assert.notEqual(await availablePort(port), port);
  assert.ok(server.listening);
});
