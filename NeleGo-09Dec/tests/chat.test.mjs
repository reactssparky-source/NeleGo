import test from "node:test";
import assert from "node:assert/strict";
import { destinations } from "../backend/data/catalog.mjs";
import { ChatInputError, hasAI, readChat, replyToChat } from "../backend/services/chat/service.mjs";
import { createGuideAnswer } from "../backend/services/chat/guide.mjs";
import { writeOnDevice } from "../frontend/src/components/chat/device-ai.ts";

function question(message, options = {}) {
  return readChat({ message, destinationId: "hampi", ...options }, destinations);
}
const answer = (message, options) => createGuideAnswer(question(message, options), destinations);

test("on-device replies use and release a fresh model session for each question", async () => {
  const signal = new AbortController().signal;
  let released = 0;
  const session = {
    async clone(options) {
      assert.equal(options.signal, signal);
      return {
        async prompt(json) {
          return JSON.parse(json).question === "food?" ? "Try Kadambuttu." : " ";
        },
        destroy() {
          released++;
        },
      };
    },
  };
  assert.equal(await writeOnDevice(session, { question: "food?" }, signal), "Try Kadambuttu.");
  await assert.rejects(writeOnDevice(session, { question: "?" }, signal));
  assert.equal(released, 2);
});

test("the travel guide resolves a named place, a follow-up topic and a changed destination", () => {
  const lunch = answer("What should I eat in Mysore?");
  assert.equal(lunch.destinationId, "mysuru");
  assert.equal(lunch.topic, "food");
  assert.match(lunch.text, /Mysore pak/);
  const follow = answer("What about Coorg?", {
    destinationId: lunch.destinationId,
    previousTopic: lunch.topic,
  });
  assert.match(follow.text, /Kadambuttu/);
  assert.equal(answer("Tell me about Kodagu", { previousTopic: "food" }).topic, "intro");
  assert.equal(answer("How accessible is it?", { destinationId: "badami" }).topic, "access");
  assert.equal(answer("nearest hotels in Coorg").topic, "stays");
  assert.equal(
    answer("Where can I find a homestay there?", { destinationId: "coorg", previousTopic: "food" })
      .topic,
    "stays",
  );
  assert.doesNotMatch(answer("What vegetarian food should I eat in Coorg?").text, /Pandi curry/);
  assert.match(answer("Plan two days in Hampi").text, /Day 2/);
  assert.match(answer("How long should I stay in Hampi?").text, /2–3 slow days/);
  assert.deepEqual(
    answer("Compare Hampi and Mysuru").places.map((p) => p.id),
    ["hampi", "mysuru"],
  );
});

test("regional questions, unlisted destinations and live conditions have distinct answers", () => {
  assert.deepEqual(
    answer("Find a beach").places.map((p) => p.id),
    ["gokarna"],
  );
  assert.deepEqual(
    answer("I love mountains, where should I go?").places.map((p) => p.id),
    ["coorg", "chikkamagaluru"],
  );
  assert.equal(answer("What is the weather in Hampi today?").topic, "season");
  assert.match(answer("What is the weather in Hampi today?").text, /live forecast/);
  assert.match(answer("Is the palace in Mysuru open today?").text, /official visitor guide/);
  assert.equal(answer("Where can I eat in Bengaluru?").places.length, 0);
  assert.equal(answer("What is the capital of France?").topic, null);
});

test("only bounded visitor input and valid catalog IDs can enter the chat", () => {
  for (const body of [
    null,
    { message: "  " },
    { message: "x".repeat(601) },
    { message: "hi", destinationId: "unknown" },
    { message: "hi", useAI: "yes" },
    { message: "hi", history: [{}] },
  ]) {
    assert.throws(() => readChat(body, destinations), ChatInputError);
  }
  assert.equal(hasAI({ OPENAI_API_KEY: "  " }), false);
});

test("choosing the guide or having no key makes no model call or database reservation", async () => {
  const never = () => assert.fail("unexpected external operation");
  const options = { env: { OPENAI_API_KEY: "fixture-only" }, reserve: never, fetcher: never };
  assert.equal((await replyToChat(question("food in Hampi"), destinations, options)).mode, "guide");
  const result = await replyToChat(question("food in Hampi", { useAI: true }), destinations, {
    ...options,
    env: {},
  });
  assert.equal(result.mode, "guide");
  assert.match(result.notice, /not connected/);
});

test("OpenAI gets bounded public guide context, recent exchanges and a server-side credential", async () => {
  const input = question("What about the history?", {
    destinationId: "mysuru",
    useAI: true,
    history: [{ question: "Mysuru food?", answer: "Mysore pak" }],
  });
  let calls = 0;
  const result = await replyToChat(input, destinations, {
    env: { OPENAI_API_KEY: "fixture-only", OPENAI_MODEL: "fixture-model" },
    reserve: () => true,
    fetcher: async (url, options) => {
      calls++;
      assert.equal(url, "https://api.openai.com/v1/responses");
      assert.equal(options.headers.Authorization, "Bearer fixture-only");
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.model, "fixture-model");
      assert.equal(JSON.parse(body.input).notes[0].name, "Mysuru");
      assert.equal(JSON.parse(body.input).lastExchanges[0].answer, "Mysore pak");
      return Response.json({
        status: "completed",
        output: [
          {
            type: "message",
            role: "assistant",
            content: [{ type: "output_text", text: "A guide-grounded answer." }],
          },
        ],
      });
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.mode, "openai");
  assert.equal(result.text, "A guide-grounded answer.");
  assert.doesNotMatch(JSON.stringify(result), /fixture-only/);
});

test("an AI outage, incomplete response or spending limit preserves the guide answer", async () => {
  const env = { OPENAI_API_KEY: "fixture-only" };
  const input = question("history of Hampi", { useAI: true });
  const capped = await replyToChat(input, destinations, {
    env,
    reserve: () => false,
    fetcher: () => assert.fail("quota"),
  });
  assert.match(capped.notice, /message limit/);
  for (const fetcher of [
    async () => new Response("", { status: 429 }),
    async () => Response.json({ status: "incomplete", output: [] }),
    async () => {
      throw Error("timeout");
    },
  ]) {
    const result = await replyToChat(input, destinations, { env, reserve: () => true, fetcher });
    assert.equal(result.mode, "guide");
    assert.match(result.text, /Vijayanagara/);
    assert.match(result.notice, /unavailable/);
  }
});
