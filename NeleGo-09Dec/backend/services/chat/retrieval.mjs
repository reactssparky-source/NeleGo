import { getDestination, listCatalog, listDistricts } from "../../data/catalog.mjs";
import { distanceKm } from "../stays/service.mjs";
const simplify = (s) =>
  String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
export async function entities(db, question) {
  const q = " " + simplify(question) + " ";
  const locate = (text) => {
    const n = simplify(text);
    if (!n) return null;
    const i = q.indexOf(" " + n + " ");
    return i < 0 ? null : { i, length: n.length };
  };
  const districts = (await listDistricts(db))
    .map((d) => ({
      d,
      match: [d.name, ...d.aliases]
        .map(locate)
        .filter(Boolean)
        .sort((a, b) => a.i - b.i || b.length - a.length)[0],
    }))
    .filter((x) => x.match)
    .sort((a, b) => a.match.i - b.match.i || b.match.length - a.match.length);
  // Read only the name index to identify entities. Full guide text is loaded for the selected IDs.
  const tokens = simplify(question).split(" "),
    phrases = new Set();
  for (let i = 0; i < tokens.length; i++)
    for (let j = i + 1; j <= Math.min(i + 10, tokens.length); j++)
      phrases.add(tokens.slice(i, j).join(" "));
  const matches = await db.all(
    "SELECT a.destination_id AS id,a.alias,p.position FROM destination_aliases a JOIN destinations p ON p.id=a.destination_id WHERE a.alias=ANY($1::text[]) ORDER BY p.position",
    Array.from(phrases),
  );
  const hits = matches
    .map((e) => ({ ...locate(e.alias), id: e.id }))
    .sort((a, b) => a.i - b.i || b.length - a.length);
  const picked = [];
  for (const h of hits)
    if (!picked.some((p) => p.id === h.id || (h.i < p.i + p.length && p.i < h.i + h.length)))
      picked.push(h);
  return {
    places: await Promise.all(picked.map(async (h) => await getDestination(db, h.id))),
    districts: districts.map((x) => x.d),
  };
}
const categories = {
  historical: /histor|heritage|architect|monument/i,
  waterfall: /waterfall|\bfalls\b/i,
  beach: /beach|coast|seaside/i,
  temple: /temple|pilgrimage/i,
  fort: /\bforts?\b/i,
  "wildlife-sanctuary": /wildlife|birds?|safari|sanctuar/i,
  "hill-station": /hill|trek|hik(e|ing)|mountain/i,
  palace: /palace/i,
  craft: /craft|artisan/i,
  garden: /garden|botanic/i,
};
export function interestTypes(question) {
  return Object.keys(categories).filter((k) => categories[k].test(question));
}
export async function ranked(
  db,
  {
    origin = null,
    districts = [],
    interests = [],
    saved = [],
    previous = [],
    budget = null,
    party = 1,
    days = 2,
    style = null,
    adventure = false,
    near = false,
    strictType = false,
    accommodation = null,
    limit = 5,
  } = {},
) {
  const args = [],
    where = [],
    bind = (v) => "$" + args.push(v);
  if (districts.length) where.push("p.district_id=ANY(" + bind(districts) + "::text[])");
  if (strictType && interests.length)
    where.push(
      "EXISTS (SELECT 1 FROM destination_types t WHERE t.destination_id=p.id AND t.type=ANY(" +
        bind(interests) +
        "::text[]))",
    );
  if (near && origin) where.push("p.id<>" + bind(origin.id));
  const point = origin
    ? "ST_SetSRID(ST_MakePoint(" +
      bind(origin.coordinates[1]) +
      "," +
      bind(origin.coordinates[0]) +
      "),4326)::geography"
    : null;
  const room = accommodation
    ? "EXISTS(SELECT 1 FROM accommodations h WHERE h.kind=" +
      bind(accommodation) +
      " AND ST_DWithin(h.location,p.location,20000))"
    : "false";
  const affinity =
    "(p.guide->'types' ?| " +
    bind(interests) +
    "::text[]) DESC,(p.id=ANY(" +
    bind(saved) +
    "::text[])) DESC";
  const order =
    near && point
      ? "p.location <-> " + point + ","
      : affinity + "," + (point ? "p.location <-> " + point + "," : "");
  const sql =
    "SELECT p.id,p.district_id,p.rank,p.guide->'types' AS types," +
    (point ? "ST_Distance(p.location," + point + ")/1000" : "NULL::float8") +
    " AS km," +
    room +
    " AS has_room FROM destinations p" +
    (where.length ? " WHERE " + where.join(" AND ") : "") +
    " ORDER BY " +
    order +
    (near && point ? affinity + "," : "") +
    "NULLIF(p.rank,0) NULLS LAST,p.position,p.id LIMIT 256";
  const rows = await db.all(sql, ...args);
  const compact = budget !== null && budget / Math.max(1, days * party) <= 2200;
  return await Promise.all(
    rows
      .map((r) => {
        const types = r.types,
          km = r.km;
        const reasons = [];
        let score = r.rank ? 4 / (1 + r.rank * 0.1) : 0;
        const hits = types.filter((t) => interests.includes(t));
        if (hits.length) {
          score += hits.length * 5;
          reasons.push("Matches your interest in " + hits.join(" and ") + ".");
        }
        if (saved.includes(r.id)) {
          score += 5;
          reasons.push("Already in your saved places.");
        }
        if (previous.includes(r.id)) {
          score += 1;
          reasons.push("You explored it earlier.");
        }
        if (districts.includes(r.district_id)) reasons.push("In a district you chose.");
        if (km !== null) {
          score += (near || compact || days <= 2 ? 8 : 3) / (1 + km / 35);
          if (compact && km < 60)
            reasons.push("A short geographical radius helps limit transfers on your budget.");
        }
        if (style === "family" && ["garden", "palace", "craft"].some((t) => types.includes(t))) {
          score += 2;
          reasons.push(
            "A sightseeing stop to consider for a family day. Check accessibility for your group.",
          );
        }
        if (adventure && ["hill-station", "fort"].some((t) => types.includes(t))) {
          score += 3;
          reasons.push("Its landscape matches your interest in outdoor exploration.");
        }
        if (r.has_room) {
          score += 2;
          reasons.push(
            "A " + accommodation + " is in the sourced directory within 20 km straight-line.",
          );
        }
        if (!reasons.length)
          reasons.push(
            r.rank
              ? "An editorial pick in the district guide."
              : "Listed in the local tourism guide.",
          );
        return { id: r.id, km, reasons, score };
      })
      .filter((r) => !near || !origin || r.id !== origin.id)
      .sort((a, b) =>
        near && origin
          ? a.km - b.km || b.score - a.score
          : b.score - a.score || (a.km ?? 0) - (b.km ?? 0),
      )
      .slice(0, limit)
      .map(async (r) => ({ ...r, place: await getDestination(db, r.id) })),
  );
}
export function card(p) {
  return {
    id: p.id,
    name: p.name,
    district: p.district,
    category: p.categoryLabel,
    intro: p.intro,
    history: p.history,
    season: p.season,
    duration: p.duration,
    access: p.access,
    nearby: p.nearby.slice(0, 3).map((x) => x.name),
    coordinates: p.coordinates,
    source: p.source,
  };
}
export async function anchorForDistrict(db, d) {
  return (
    (await listCatalog(db, { district: d.id, popular: true, limit: 1 })).destinations[0] ||
    (await listCatalog(db, { district: d.id, limit: 1 })).destinations[0]
  );
}
