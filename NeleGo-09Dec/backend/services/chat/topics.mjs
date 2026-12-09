// A small nearest-example classifier. Rare words carry more weight than common
// words, so “temple opening hours” matches visiting status ahead of history.
const examples = {
  food: [
    "local food dishes cuisine delicacies",
    "what should I eat or taste",
    "vegetarian meals for lunch",
    "traditional breakfast snacks sweets",
    "which coffee or curry should I try",
    "recommend something to eat",
  ],
  history: [
    "tell me the history",
    "who built this temple and when",
    "dynasty kingdom palace architecture origins",
    "historical background monuments",
    "when was it founded",
  ],
  culture: [
    "local culture traditions",
    "festivals artists crafts markets",
    "what are the people and customs like",
    "music dance performances and textiles",
  ],
  access: [
    "accessibility for wheelchair users",
    "step free accessible routes",
    "mobility elderly parents seniors",
    "uneven paths stairs walking difficulty",
    "with a stroller or a walking aid",
  ],
  care: [
    "how can we protect the heritage",
    "responsible tourism conservation etiquette",
    "respect the temple and local community",
    "preserve monuments reduce waste litter",
    "taking photographs touching carvings",
  ],
  season: [
    "best time to visit",
    "which season or month",
    "winter summer monsoon weather",
    "is December a good time to go",
    "when should I go",
    "rainy months",
  ],
  status: [
    "open today or closed now",
    "current status of this site",
    "heritage designation UNESCO listed",
    "entry fees tickets opening hours timings",
    "live updates permits closures",
  ],
  stays: [
    "nearest stays",
    "hotel room homestay guesthouse hostel resort pg",
    "where can I stay overnight",
    "compare booking prices ratings and availability",
    "accommodation near here",
  ],
  nearby: [
    "nearby places and attractions",
    "what else is close by",
    "things to see around here",
    "which sights are worth a detour",
    "where else can I go nearby",
  ],
  plan: [
    "plan a day trip itinerary",
    "plan two days or a weekend",
    "first morning and afternoon stops",
    "how many days should I spend",
    "build me a travel plan",
    "day by day route",
  ],
  intro: [
    "tell me about this place",
    "what is it like",
    "overview highlights",
    "why should I visit",
    "what is it famous for",
    "introduce this destination",
  ],
  explore: [
    "where should I go in Karnataka",
    "recommend a destination",
    "find a beach",
    "best places for beaches coast seaside",
    "coffee hills forests mountains",
    "temple towns and heritage destinations",
    "show all destinations",
  ],
};

const ignored = new Set(
  "a an the i we me my our to of or and can could would should what which how do does is are it at by with for in on there that this you your about some please tell show any around visit".split(
    " ",
  ),
);

export function normalize(text) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

function tokens(text) {
  return [
    ...new Set(
      normalize(text)
        .split(" ")
        .filter((word) => word && !ignored.has(word))
        .map((word) => (word.length > 4 ? word.replace(/ies$/, "y").replace(/s$/, "") : word)),
    ),
  ];
}

const samples = Object.entries(examples).flatMap(([topic, phrases]) =>
  phrases.map((phrase) => ({ topic, words: tokens(phrase) })),
);
const frequency = new Map();
for (const { words } of samples) {
  for (const word of words) frequency.set(word, (frequency.get(word) || 0) + 1);
}
function weight(word) {
  return 1 + Math.log((samples.length + 1) / ((frequency.get(word) || 0) + 1));
}
function magnitude(words) {
  return Math.sqrt(words.reduce((sum, word) => sum + weight(word) ** 2, 0));
}
for (const sample of samples) sample.length = magnitude(sample.words);

export function classify(question) {
  const words = tokens(question);
  const length = magnitude(words);
  if (!length) return null;
  const scores = new Map();
  for (const sample of samples) {
    const overlap = sample.words.filter((word) => words.includes(word));
    const dot = overlap.reduce((sum, word) => sum + weight(word) ** 2, 0);
    const similarity = dot / (length * sample.length);
    if (similarity > (scores.get(sample.topic) || 0)) scores.set(sample.topic, similarity);
  }
  const best = [...scores].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 0.14 ? best[0] : null;
}

export function validTopic(value) {
  return typeof value === "string" && Object.hasOwn(examples, value);
}
