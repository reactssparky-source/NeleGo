import { entities, interestTypes, anchorForDistrict } from "./retrieval.mjs";
const words = {
  a: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
};
const num = (s) => Number(s) || words[s];
export async function understand(db, message) {
  const q = message.toLowerCase().replace(/[‐‑–]/g, "-");
  const { places, districts } = await entities(db, q);
  const duration = q.match(
    /\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|a)[ -]+days?\b/,
  );
  const people = q.match(
    /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:people|persons?|travell?ers?|adults?|friends|of us|members?)\b/,
  );
  const money =
    q.match(/(?:₹|rs\.?|inr|budget(?: of)?)\s*([\d,]+(?:\.\d+)?)\s*(k\b)?/) ||
    q.match(/([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:rupees|inr)\b/);
  const budget = money ? Math.round(+money[1].replaceAll(",", "") * (money[2] ? 1000 : 1)) : null;
  const interest = interestTypes(q);
  if (/\bnature\b/.test(q) && !interest.length)
    interest.push("hill-station", "waterfall", "wildlife-sanctuary");
  if (/\bcultur(?:e|al)\b/.test(q) && !interest.length) interest.push("historical", "craft");
  const date = q.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
  if (!date.length) {
    const written =
      q.match(
        /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}\b/g,
      ) || [];
    for (const v of written) {
      const n = Date.parse(v.replace(/(\d)(st|nd|rd|th)\b/g, "$1") + " UTC");
      if (Number.isFinite(n)) date.push(new Date(n).toISOString().slice(0, 10));
    }
  }
  const edit =
    /^(?:please |can you |could you )?(?:replace|swap|add|include|reduce|shorten|extend|remove|avoid|change|switch|make (?:it|the (?:itinerary|trip))|start (?:instead |from))/i.test(
      q,
    );
  const compare =
    /\bcompar(?:e|ison)|\bversus\b|\bvs\.?\b|\bwhich (?:is|one is) better\b/.test(q) ||
    (places.length >= 2 && /\bor\b/.test(q));
  const lodging =
    /\b(hotels?|resorts?|rooms?|homestays?|accommodations?|lodging|pgs?|stays?|parking|swimming pool)\b/.test(
      q,
    );
  const near = /\bnear(?:by|est)?\b|\baround\b|\bclose to\b|\bother attractions\b/.test(q);
  const navigation =
    /\b(route|drive|driving|road distance|distance between|how far|navigate|travel time|get from)\b/.test(
      q,
    ) && !/\broad trip\b/.test(q);
  const transport = /\b(trains?|buses|bus|rail|taxi|transportation|transport|metro)\b/.test(q);
  const plan =
    !compare &&
    (/\bplan\b|\bitinerar(?:y|ies)\b|\broad trip\b|\bday[- ]wise\b|\btrip (?:covering|within)\b/.test(
      q,
    ) ||
      (duration && /\bvisit|trip|suggest|travel\b/.test(q)));
  const cheap = /afford|budget|cheap|econom|low.cost/.test(q);
  const kind = /resort/.test(q)
    ? "resort"
    : /homestay/.test(q)
      ? "homestay"
      : /\bhotel/.test(q)
        ? "hotel"
        : /\bpgs?\b/.test(q)
          ? "pg"
          : /\brooms?\b/.test(q)
            ? "rooms"
            : null;
  const originPart = q.match(
    /\b(?:from|starting (?:in|at)|based in|starting (?:point|location) (?:is|to)|starting location to|near|around)\s+([^,.!?]+)/,
  )?.[1];
  const o = originPart
    ? await entities(db, originPart.split(/\s+(?:to|covering|for|and then|via|with)\s+/)[0])
    : null;
  const origin =
    o?.places[0] || (o?.districts[0] ? await anchorForDistrict(db, o.districts[0]) : null);
  const tags = [];
  const add = (condition, t) => {
    if (condition) tags.push(t);
  };
  add(plan, "itinerary");
  add(edit, "edit");
  add(compare, "comparison");
  add(lodging, "accommodation");
  add(navigation, "route");
  add(transport, "transport");
  add(cheap || budget, "budget");
  add((near && !lodging) || /nearby (?:histor|attraction|places)/.test(q), "nearby");
  add(districts.length && /\bdistrict|places in|attractions in/.test(q), "district");
  add(
    /suggest|recommend|discover|explor|places|weekend|attractions|what can i|what to see|where (?:can|should)|find |show /i.test(
      q,
    ) ||
      (interest.length > 0 &&
        !places.length &&
        !districts.length &&
        !/season|history of|tell me|best time/.test(q)),
    "discovery",
  );
  add(/history|historic|heritage|cultur|architect/.test(q), "heritage");
  add(/season|best time|when (?:can|to|should)|weather/.test(q), "season");
  if (!tags.length) tags.push("general");
  return {
    tags,
    places,
    districts,
    origin,
    interest,
    days: duration ? num(duration[1]) : /\bweekend\b/.test(q) ? 2 : null,
    party: people ? num(people[1]) : /\bsolo\b/.test(q) ? 1 : null,
    budget,
    cheap,
    kind,
    facilities: [
      [/parking/, "Parking"],
      [/wi-?fi/, "Wi-Fi"],
      [/wheelchair|step.free/, "Wheelchair access"],
      [/pool/, "Swimming pool"],
      [/restaurant|dining/, "Restaurant"],
    ]
      .filter(([re]) => re.test(q))
      .map(([, v]) => v),
    style: /family|children|kids/.test(q) ? "family" : /\bsolo|alone\b/.test(q) ? "solo" : null,
    adventure: /adventure|hik(e|ing)|trek/.test(q),
    pace: /slow|relaxed|leisurely/.test(q) ? "slow" : /standard|brisk/.test(q) ? "standard" : null,
    transport: /train|rail/.test(q)
      ? "rail"
      : /bus/.test(q)
        ? "bus"
        : /drive|car|road trip/.test(q)
          ? "car"
          : null,
    startDate: date[0] || null,
    endDate: date[1] || null,
    special: /wheelchair|step.free|accessib/.test(q)
      ? "Check step-free access with each operator."
      : null,
    edit,
    compare,
    near,
    plan,
    lodging,
  };
}
