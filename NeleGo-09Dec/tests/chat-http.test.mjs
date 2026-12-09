import { testDatabase } from "./support/postgres.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../backend/app.mjs";
import { quotaParameters, cleanUsage, reserveUsage } from "../backend/services/chat/quota.mjs";

test("the chat HTTP route serves the public guide and limits cloud usage without saving conversations", async (t) => {
  let calls = 0;
  const { app, database } = await createApp({
    database: await testDatabase(t),
    chatOptions: {
      env: { OPENAI_API_KEY: "test-only" },
      fetcher: async () => {
        calls++;
        return Response.json({
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "output_text", text: "Fixture reply" }],
            },
          ],
        });
      },
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/chat";
  const post = (body, headers = {}) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  assert.deepEqual(await (await fetch(url)).json(), { openAI: true, groq: false });
  assert.equal((await post({ message: "hello" }, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await post({ message: " " })).status, 400);
  const guide = await post({ message: "What should I eat in Coorg?" });
  const cookie = guide.headers.get("set-cookie").split(";")[0];
  assert.match((await guide.json()).text, /Kadambuttu/);
  for (let i = 0; i < 9; i++) {
    const reply = await (
      await post({ message: "History of Hampi", useAI: true }, { Cookie: cookie })
    ).json();
    assert.equal(reply.mode, i < 8 ? "openai" : "guide");
  }
  assert.equal(calls, 8);
  const record = await database.one("SELECT * FROM chat_usage LIMIT 1");
  assert.deepEqual(Object.keys(record), ["id", "visitor_id", "created_at"]);
  const now = Date.now();
  const put = (...p) => database.run(reserveUsage, ...p);
  for (let i = 0; i < 92; i++)
    assert.equal((await put(...quotaParameters("guest" + i, now).reserve)).rowCount, 1);
  assert.equal((await put(...quotaParameters("another", now).reserve)).rowCount, 0);
  const later = quotaParameters("another", now + 86400001);
  await database.run(cleanUsage, later.dayAgo);
  assert.equal((await put(...later.reserve)).rowCount, 1);
});
