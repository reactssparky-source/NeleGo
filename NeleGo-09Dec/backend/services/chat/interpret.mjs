import { requestGroq } from "./groq-client.mjs";
const intents = [
  "discovery",
  "district",
  "nearby",
  "season",
  "heritage",
  "comparison",
  "route",
  "transport",
  "accommodation",
  "budget",
  "itinerary",
  "general",
];
// For an unrecognised paraphrase the model may identify topics, never create facts or place IDs.
export async function clarifyIntent(u, input, options) {
  if (
    u.tags.length !== 1 ||
    u.tags[0] !== "general" ||
    !/[\p{L}]{3}/u.test(input.message) ||
    !options.env.GROQ_API_KEY ||
    !(input.provider === "groq" || (input.useAI && !input.provider))
  )
    return u;
  try {
    if (!(await options.reserve())) return u;
    const r = await requestGroq(
      "Classify this Karnataka tourism request. Return a JSON object with intents chosen only from the allowed labels. Do not invent entities or logistics. Use general for food, greetings and unrelated requests.",
      {
        question: input.message,
        priorTopic: input.previousTopic,
        matchedPlaces: u.places.map((p) => p.name),
        allowed: intents,
      },
      { ...options, tokens: 500 },
    );
    if (
      !Array.isArray(r?.intents) ||
      r.intents.length < 1 ||
      r.intents.length > 4 ||
      r.intents.some((t) => !intents.includes(t))
    )
      return u;
    const tags = [...new Set(r.intents)];
    return {
      ...u,
      tags,
      plan: tags.includes("itinerary"),
      near: tags.includes("nearby"),
      lodging: tags.includes("accommodation"),
      compare: tags.includes("comparison"),
    };
  } catch {
    return u;
  }
}
