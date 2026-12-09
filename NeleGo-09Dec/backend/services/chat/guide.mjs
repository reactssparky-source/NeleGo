import { classify, normalize } from "./topics.mjs";

// Place names and common spellings. Generic search tags like “temple” are
// intentionally absent because they describe more than one destination.
const names = {
  hampi: ["vijayanagara", "hosapete", "hospet", "stone chariot"],
  coorg: ["kodagu", "madikeri"],
  gokarna: ["kudle", "om beach"],
  chikkamagaluru: ["chikmagalur", "chikkamagalur", "chikmagaluru", "mullayanagiri"],
  mysuru: ["mysore"],
  belur: ["halebidu", "halebeedu"],
  pattadakal: ["pattadakallu"],
  badami: ["vatapi"],
};

export function mentionedPlaces(question, guides) {
  const haystack = " " + normalize(question) + " ";
  const byName = guides
    .map((place) => {
      const words = [
        place.id,
        place.name,
        place.kannada,
        ...(names[place.id] || []),
        ...(place.types && !names[place.id] ? place.aliases || [] : []),
      ];
      const positions = words
        .filter((w) => w && w.trim())
        .map((word) => haystack.indexOf(" " + normalize(word) + " "))
        .filter((i) => i >= 0);
      return {
        place,
        direct: normalize(question).includes(normalize(place.name)) ? place.name.length : 0,
        position: positions.length ? Math.min(...positions) : -1,
      };
    })
    .filter((hit) => hit.position >= 0)
    .sort((a, b) => a.position - b.position || b.direct - a.direct)
    .map((hit) => hit.place);
  if (byName.length) return byName;
  const byLandmark = guides.filter((place) =>
    place.nearby.some((stop) => haystack.includes(" " + normalize(stop.name) + " ")),
  );
  return byLandmark.length === 1 ? byLandmark : [];
}

function outsideCatalog(message) {
  const q = normalize(message);
  if (
    /\b(bengaluru|bangalore|udupi|mangaluru|mangalore|hubballi|dharwad|bidar|delhi|mumbai|chennai|goa)\b/.test(
      q,
    )
  )
    return true;
  const named = message.match(
    /\b(?:in|near|around)\s+(\p{Lu}[\p{L}-]+(?:\s+\p{Lu}[\p{L}-]+)?)\s*[?!.]*$/u,
  );
  return Boolean(
    named &&
      !/^(?:karnataka|winter|summer|monsoon|january|february|march|april|may|june|july|august|september|october|november|december)$/i.test(
        named[1],
      ),
  );
}

function itinerary(place, question) {
  if (/\b(how long|how many days|duration)\b/i.test(question))
    return "Allow " + place.duration + ". " + place.tip;
  const [first, second, third] = place.nearby;
  if (!first) return place.tip;
  const twoDays = /\b(two|2|weekend)\b/i.test(question);
  const stops = [twoDays ? "Day 1" : "Morning", first.name + " — " + first.note + "."];
  let text =
    stops.join(" · ") +
    (place.food[0] ? "\nLunch · Try " + place.food[0].name + " at a local eatery." : "");
  if (second)
    text +=
      "\n" + (twoDays ? "Day 2" : "Afternoon") + " · " + second.name + " — " + second.note + ".";
  if (twoDays && third) text += " If time allows, add " + third.name + ".";
  return text + "\n\n" + place.tip;
}

function answerFor(place, topic, question) {
  switch (topic) {
    case "food": {
      const dietary = /\b(veg|vegetarian|vegan|plant based|no meat|meat free)\b/i.test(question);
      const dishes = dietary
        ? place.food.filter(
            (item) =>
              !/\b(fish|pork|meat|chicken|prawn|beef)\b/i.test(item.name + " " + item.description),
          )
        : place.food;
      let text = dishes.map((item) => item.name + " — " + item.description).join("\n");
      if (dietary || /\ballerg/i.test(question))
        text +=
          "\n\nTell the host your dietary needs and ask which ingredients and cooking surfaces are used.";
      return text;
    }
    case "history":
      return place.history;
    case "culture":
      return place.culture.title + "\n" + place.culture.text;
    case "care":
      return place.care;
    case "access":
      return place.access;
    case "nearby":
      return (
        place.nearby.map((item) => item.name + " — " + item.note).join("\n") ||
        "There are no further sourced stops nearby in this guide. Check the district directory."
      );
    case "season":
      return (
        "NeleGo’s suggested season is " +
        place.season +
        ". Allow " +
        place.duration +
        " for the visit. " +
        place.tip
      );
    case "status":
      return (
        place.status +
        "\n" +
        place.statusNote +
        " Check the official visitor guide for today’s opening hours, tickets and closures."
      );
    case "stays":
      return (
        "Open Nearby stays for " +
        place.name +
        ", choose your dates and compare the listed properties. Check the provider for current availability and the total for your dates."
      );
    case "plan":
      return itinerary(place, question);
    default:
      return place.intro + "\n\n" + place.tip;
  }
}

function suggestions(topic, place) {
  if (topic === "explore")
    return ["Plan a day in Hampi", "Where should I eat in Mysuru?", "What is Coorg like?"];
  if (!place) return ["Tell me about Hampi", "Find a beach", "Plan a weekend in Coorg"];
  const next = [
    ["plan", "Plan a day there"],
    ["food", "What should I eat?"],
    ["access", "How accessible is it?"],
    ["nearby", "What’s nearby?"],
  ];
  return next
    .filter(([key]) => key !== topic)
    .slice(0, 3)
    .map(([, label]) => label);
}

export function createGuideAnswer(input, guides) {
  const { message, destinationId, previousTopic } = input;
  const explicit = mentionedPlaces(message, guides);
  const focus = explicit[0] || guides.find((place) => place.id === destinationId);
  const q = normalize(message);
  let topic = classify(message);
  if (
    /\b(homestays?|hotels?|hostels?|guest\s?houses?|resorts?|accommodations?|lodging|pgs?|airbnb|goibibo|makemytrip)\b/.test(
      q,
    )
  )
    topic = "stays";
  if (/\b(how long|how many days|duration)\b/.test(q)) topic = "plan";
  if (/^(tell me about|introduce me to|what is it like in)\b/.test(q) && explicit.length)
    topic = "intro";
  const live = /\b(today|tonight|tomorrow|right now|current|live|this week)\b/.test(q);
  const liveWeather = live && /\b(weather|forecast|temperature|raining|rain|snow)\b/.test(q);
  if (liveWeather) topic = "season";
  if (/\b(compare|versus|vs|or)\b/.test(q) && explicit.length > 1 && topic === "explore")
    topic = "intro";
  if (!topic && (explicit.length || /^(and |what about |how about |more|there|that place)/.test(q)))
    topic = previousTopic || "intro";
  const greeting = /^(hi|hello|hey|namaste|namaskara|thanks|thank you|help|ನಮಸ್ಕಾರ)[ !.]*$/.test(q);
  const stateQuestion = !explicit.length && /\bkarnataka\b/.test(q);
  const regional =
    !explicit.length && (topic === "explore" || (stateQuestion && (!topic || topic === "intro")));
  const category = /\b(coast|sea|beach|beaches|seaside)\b/.test(q)
    ? "coast"
    : /\b(hills?|forests?|mountains?|coffee country|western ghats)\b/.test(q)
      ? "ghats"
      : /\b(heritage|temple|history)\b/.test(q)
        ? "heritage"
        : null;
  let places = [];
  let text;
  if (!explicit.length && outsideCatalog(message)) {
    return {
      mode: "guide",
      text:
        "I don’t have a destination guide for that place yet. I can help with " +
        guides
          .slice(0, 5)
          .map((place) => place.name)
          .join(", ") +
        ".",
      places: [],
      destinationId: null,
      topic: null,
      suggestions: suggestions("explore"),
    };
  } else if (greeting || regional) {
    topic = "explore";
    places = category
      ? guides.filter((place) => place.category === category).slice(0, 3)
      : ["hampi", "coorg", "gokarna"]
          .map((id) => guides.find((place) => place.id === id))
          .filter(Boolean);
    text =
      (greeting ? "Namaskara! " : "") +
      "Here are a few places to start.\n\n" +
      places.map((place) => place.name + " · " + place.tagline).join("\n") +
      "\n\nWhich one would you like to explore?";
  } else if (stateQuestion && topic) {
    places = ["hampi", "coorg", "gokarna"]
      .map((id) => guides.find((place) => place.id === id))
      .filter(Boolean);
    text = places.map((place) => place.name + "\n" + answerFor(place, topic, message)).join("\n\n");
  } else if (!topic || !focus) {
    text = !topic
      ? "I can look up food, history, nearby stops, access and itineraries in NeleGo’s guides. Try “What should I eat in Mysuru?”"
      : "Which place do you have in mind? " +
        guides
          .slice(0, 5)
          .map((place) => place.name)
          .join(", ") +
        " are in the guide.";
  } else {
    places = explicit.length > 1 ? explicit.slice(0, 2) : [focus];
    text = places.map((place) => place.name + "\n" + answerFor(place, topic, message)).join("\n\n");
    if (liveWeather)
      text = "I don’t have a live forecast. Here’s the seasonal travel guidance.\n\n" + text;
  }
  return {
    mode: "guide",
    text,
    topic: topic || null,
    destinationId: regional || greeting ? null : focus?.id || null,
    places: places.map((place) => ({
      id: place.id,
      name: place.name,
      source: place.source,
      heritageSource: topic === "history" || topic === "status" ? place.heritageSource : undefined,
    })),
    suggestions: suggestions(topic, focus),
  };
}

// Only these public catalog fields can become model context.
export function guideNotes(place) {
  if (!place) return null;
  const {
    name,
    region,
    history,
    status,
    statusNote,
    season,
    duration,
    access,
    care,
    tip,
    food,
    culture,
    nearby,
    intro,
  } = place;
  return {
    name,
    region,
    intro,
    history,
    status,
    statusNote,
    season,
    duration,
    access,
    care,
    tip,
    food,
    culture,
    nearby: nearby.map(({ name, note }) => ({ name, note })),
  };
}
