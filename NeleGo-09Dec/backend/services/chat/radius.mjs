import { nearby, SpatialError } from "../spatial.mjs";
import { getDestination } from "../../data/catalog.mjs";
import { remember } from "./memory.mjs";
const words = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10 };
const measures =
  /\b(?:within|in a radius of|in the radius of|up to)\s+(?:(\d+(?:\.\d+)?|a|an|one|two|three|four|five|ten)\s*)?(kilomet(?:re|er)s?|kms?|met(?:er|re)s?|m)\b/i;
const categories = [
  [/\b(grocer(?:y|ies)|grocery stores?|supermarkets?|kirana shops?)\b/i, "grocery"],
  [/\b(infirmar(?:y|ies)|medical centres?|health centres?)\b/i, "medical"],
  [/\b(clinics?|doctors?)\b/i, "clinic"],
  [/\b(medical stores?|chemists?|drugstores?)\b/i, "medicines"],
  [/\b(public toilets?|washrooms?|restrooms?)\b/i, "toilets"],
  [/\bdrinking water\b/i, "drinking-water"],
  [/\b(bus stops?|bus stations?|taxi stands?|public transport)\b/i, "transit"],
  [/\b(railway|train) stations?\b/i, "rail"],
  [/\b(bakeries|bakery)\b/i, "bakery"],
  [/\b(charging stations?|ev charging)\b/i, "charging-station"],
  [/\btemples?\b/i, "temple"],
  [/\bwaterfalls?\b/i, "waterfall"],
  [/\bbeaches?\b/i, "beach"],
  [/\bforts?\b/i, "fort"],
  [/\bpalaces?\b/i, "palace"],
  [/\bgardens?\b/i, "garden"],
  [/\bhill stations?\b/i, "hill-station"],
  [/\b(wildlife|sanctuary|sanctuaries)\b/i, "wildlife-sanctuary"],
  [/\bheritage|historical\b/i, "historical"],
  [/\bresorts?\b/i, "resort"],
  [/\bhomestays?\b/i, "homestay"],
  [/\bhotels?\b/i, "hotel"],
  [/\brooms?\b/i, "rooms"],
  [/\bpgs?\b/i, "pg"],
  [/\bcaf[eé]s?\b/i, "cafe"],
  [/\brestaurants?\b/i, "restaurant"],
  [/\batms?\b/i, "atm"],
  [/\b(petrol pumps?|fuel stations?|gas stations?)\b/i, "fuel"],
  [/\bhospitals?\b/i, "hospital"],
  [/\bpharmac(?:y|ies)\b/i, "pharmacy"],
  [/\b(museums?)\b/i, "museum"],
  [/\bparking\b/i, "parking"],
];
export async function radiusAnswer(db, input, memory, owner) {
  const m = measures.exec(input.message);
  if (!m) return null;
  const n = Number(m[1] || 1) || words[m[1]?.toLowerCase()] || 0;
  const radiusKm = n * (/^k/i.test(m[2]) ? 1 : 0.001);
  const before = input.message.slice(0, m.index).trim(),
    after = input.message
      .slice(m.index + m[0].length)
      .trim()
      .replace(/[?.!]+$/, "");
  const originWords = after.match(/^(?:radius\s+)?(?:of|from|around|near)\s+(.+)$/i)?.[1]?.trim();
  const originId =
    originWords && !/^(?:here|there|me|the selected (?:place|point)|this place)$/i.test(originWords)
      ? originWords
      : input.destinationId || memory.lastRadiusOrigin || memory.lastPlaces?.[0];
  const selector = before || after.replace(/^.*?\b(?:which|what)\s+/i, "");
  const matched = categories.find(([regex]) => regex.test(selector));
  const generic =
    /\b(places?|stops?|spots?|attractions?|destinations?|sites?|stays?|lodging|accommodation|anything|everything|nearby)\b/i;
  const kind = /\b(stays?|lodging|accommodation)\b/i.test(selector) && !matched ? "stay" : "all";
  const category = matched?.[1] || "all";
  const term =
    !matched && !generic.test(selector)
      ? selector
          .replace(
            /^(?:(?:which|what|show|list|find|suggest|me|are|there|any|all|the|please|can|you)\s+)+/i,
            "",
          )
          .replace(/\s+(?:are|is|lie|located|exist)\s*$/i, "")
          .trim()
      : "";
  const base = {
    mode: "guide",
    topic: "nearby",
    destinationId: input.destinationId,
    places: [],
    links: [],
    suggestions: ["Find temples within 1 km", "Find stays within 5 km"],
    intents: ["nearby", "radius"],
    fixedFacts: true,
  };
  if (!originId)
    return {
      ...base,
      text: "Which place should I measure from? Give a mapped name, or select a place on the map.",
    };
  try {
    const result = await nearby(db, {
      origin: originId,
      radiusKm,
      kind,
      category,
      q: term,
      limit: 8,
    });
    const heading = "Within " + radiusKm + " km of " + result.origin.name + " (straight-line)";
    const lines = result.items.map(
      (p) =>
        "• " +
        p.name +
        " — " +
        (p.distanceKm < 1
          ? Math.round(p.distanceKm * 1000) + " m"
          : p.distanceKm.toFixed(2) + " km"),
    );
    const source = result.origin.guideId ? await getDestination(db, result.origin.guideId) : null;
    await remember(db, owner, {
      lastRadiusOrigin: result.origin.id,
      lastPlaces: source ? [source.id] : memory.lastPlaces || [],
      lastMapId: input.destinationId || null,
    });
    return {
      ...base,
      destinationId: source?.id || input.destinationId,
      places: source ? [{ id: source.id, name: source.name, source: source.source }] : [],
      text:
        heading +
        "\n" +
        (lines.length
          ? lines.join("\n") + (result.hasMore ? "\nThe map search has more matches." : "")
          : "I found no matching entries in NeleGo’s mapped directory at this radius.") +
        (/\b(driv|road|walk)/i.test(input.message)
          ? "\nChoose both stops under Driving route to open directions in Google Maps."
          : ""),
      spatial: result,
    };
  } catch (e) {
    if (e instanceof SpatialError) return { ...base, text: e.message };
    throw e;
  }
}
