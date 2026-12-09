import { readFileSync } from "node:fs";
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
// These eight original editorial guides retain their IDs and original text.
export const destinations = read("./destinations.json");
export const tourismTypes = [
  "historical",
  "waterfall",
  "beach",
  "temple",
  "fort",
  "wildlife-sanctuary",
  "hill-station",
  "palace",
  "garden",
  "craft",
  "reservoir",
];
const oldTypes = {
  hampi: ["historical", "temple"],
  coorg: ["hill-station"],
  gokarna: ["beach", "temple"],
  chikkamagaluru: ["hill-station"],
  mysuru: ["historical", "palace"],
  belur: ["temple", "historical"],
  pattadakal: ["temple", "historical"],
  badami: ["temple", "historical", "fort"],
};
export function normalize(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .trim();
}
// The standalone ZIP includes a dated OSM extract. Preserve edits and later imports.
async function seedNearbyPlaces(db) {
  const release = "nearby-karnataka-roads-2026-12-09";
  if (await db.one("SELECT 1 FROM catalog_releases WHERE id=$1", release)) return;
  const points = read("./osm-places.json");
  const labels = {
    grocery: "Grocery shop",
    clinic: "Clinic",
    hospital: "Hospital",
    pharmacy: "Pharmacy",
    dental: "Dental clinic",
    bank: "Bank",
    market: "Market",
    police: "Police station",
    rail: "Railway station",
    taxi: "Taxi stand",
    parking: "Parking",
    bakery: "Bakery",
    toilets: "Public toilet",
    information: "Visitor information",
    "bus-stop": "Bus stop",
    "bus-station": "Bus station",
    "drinking-water": "Drinking water",
    "charging-station": "EV charging",
    "medical-store": "Medical shop",
    "post-office": "Post office",
    "bicycle-parking": "Cycle parking",
    atm: "ATM",
    fuel: "Fuel station",
    cafe: "Café",
    restaurant: "Food outlet",
    temple: "Temple",
    fort: "Fort",
    waterfall: "Waterfall",
    beach: "Beach",
    viewpoint: "Viewpoint",
  };
  for (let i = 0; i < points.length; i += 2500) {
    const batch = points.slice(i, i + 2500).map((p) => ({
      ...p,
      id: "osm-" + p.id.replace("/", "-"),
      name: p.name || (labels[p.category] || p.category.replaceAll("-", " ")) + " (name unlisted)",
      alias: p.name ? simplify(p.name) : "",
      source: "https://www.openstreetmap.org/" + p.id,
    }));
    await db.run(
      `INSERT INTO osm_places(id,name,alias,category,latitude,longitude,source)
        SELECT id,name,alias,category,latitude,longitude,source FROM jsonb_to_recordset($1::jsonb)
        AS p(id text,name text,alias text,category text,latitude float8,longitude float8,source text)
        ON CONFLICT(id) DO NOTHING`,
      JSON.stringify(batch),
    );
  }
  await db.run("ANALYZE osm_places");
  await db.run("INSERT INTO catalog_releases VALUES($1,$2)", release, Date.now());
}
export async function seedCatalog(db) {
  // Both fresh installs and existing projects use the same migration lock and transaction.
  await seedInitialCatalog(db);
  await seedDistrictSites(db);
  await seedNearbyPlaces(db);
  const lodgingRelease = "lodging-2026-12-04";
  if (!(await db.one("SELECT 1 FROM catalog_releases WHERE id=$1", lodgingRelease))) {
    // Store the dated map extract separately from live offers. PostGIS indexes the generated points.
    await db.run(
      `INSERT INTO accommodations(id,name,kind,latitude,longitude,data)
      SELECT p->>'id',p->>'name',p->>'kind',
             (p->'coordinates'->>0)::double precision,(p->'coordinates'->>1)::double precision,p
      FROM jsonb_array_elements($1::jsonb) AS records(p)
      ON CONFLICT(id) DO NOTHING`,
      JSON.stringify(read("./osm-stays.json")),
    );
    await db.run("INSERT INTO catalog_releases VALUES($1,$2)", lodgingRelease, Date.now());
  }
  const cultureRelease = "living-heritage-2026-12-04";
  if (!(await db.one("SELECT 1 FROM catalog_releases WHERE id=$1", cultureRelease))) {
    for (const [index, entry] of read("./living-heritage.json").entries())
      await db.run(
        "INSERT INTO living_heritage(id,category,title,region,data,position) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING",
        entry.id,
        entry.category,
        entry.title,
        entry.region,
        entry,
        index,
      );
    await db.run("INSERT INTO catalog_releases VALUES($1,$2)", cultureRelease, Date.now());
  }
  const release = "heritage-guides-2026-12-04";
  if (await db.one("SELECT 1 FROM catalog_releases WHERE id=$1", release)) return;
  const originals = [
    ...destinations,
    ...read("./attractions.json"),
    ...read("./district-sites.json"),
  ];
  const photos = read("./district-photos.json");
  const updates = read("./heritage-guides.json");
  // Patch only the fields still matching our previous edition. Keep local editor changes.
  for (const original of originals) {
    const id = original.id;
    const current = await getDestination(db, id);
    if (!current || !updates[id]) continue;
    const baseline = { ...original, ...photos[id] };
    const patch = {};
    for (const [field, value] of Object.entries(updates[id])) {
      if (current[field] !== baseline[field]) continue;
      if (field === "imageAlt" && current.image !== baseline.image) continue;
      patch[field] = value;
    }
    if (patch.intro) patch.reviewedAt = "2026-12-04";
    if (Object.keys(patch).length)
      await db.run("UPDATE destinations SET guide=guide || $2::jsonb WHERE id=$1", id, patch);
  }
  await db.run("INSERT INTO catalog_releases VALUES($1,$2)", release, Date.now());
}
async function seedDistrictSites(db) {
  const release = "district-sites-and-stays-2026-12";
  if (await db.one("SELECT 1 FROM catalog_releases WHERE id=$1", release)) return;
  const districts = new Map((await db.all("SELECT * FROM districts")).map((d) => [d.id, d]));
  let { next } = await db.one("SELECT COALESCE(max(position), -1) + 1 AS next FROM destinations");
  for (const place of read("./district-sites.json")) {
    if (await getDestination(db, place.id)) continue;
    await storeDestination(db, place, districts.get(place.districtId), next++);
  }
  // Only replace the five original generated maps. Preserve editor-supplied text and images.
  for (const [id, photo] of Object.entries(read("./district-photos.json"))) {
    await db.run(
      "UPDATE destinations SET guide=guide || $2::jsonb WHERE id=$1 AND guide->>'image'=$3 AND guide->>'imageAlt' LIKE 'Coordinate map for %'",
      id,
      photo,
      "/images/districts/" + id + ".webp",
    );
  }
  await db.run("INSERT INTO catalog_releases VALUES($1,$2)", release, Date.now());
}

async function seedInitialCatalog(db) {
  const release = "karnataka-31-v1";
  if (await db.one("SELECT 1 FROM catalog_releases WHERE id=$1", release)) return;
  const districts = read("./districts.json");
  const extra = read("./attractions.json");
  const accommodation = read("./accommodations.json");
  for (const d of districts)
    await db.run(
      "INSERT INTO districts(id,name,description,aliases,source) VALUES ($1,$2,$3,$4,$5)",
      d.id,
      d.name,
      d.description,
      JSON.stringify(d.aliases),
      d.source,
    );
  const map = new Map(districts.map((d) => [d.name, d]));
  const popular = [
    "hampi",
    "mysuru",
    "coorg",
    "gokarna",
    "badami",
    "chikkamagaluru",
    "belur",
    "jog-falls",
    "lalbagh-botanical-garden",
    "nandi-hills",
    "bandipur-national-park",
    "gol-gumbaz",
  ];
  for (const [index, original] of [...destinations, ...extra].entries()) {
    const districtName = original.id === "gokarna" ? "Uttara Kannada" : original.district;
    const d = map.get(districtName);
    if (!d) throw Error("Missing district for " + original.id);
    const rank = popular.indexOf(original.id) + 1;
    const p = {
      ...original,
      district: d.name,
      districtId: d.id,
      types: original.types || oldTypes[original.id],
      popularRank: rank || null,
      reviewedAt: original.reviewedAt || "2026-11-08",
    };
    await storeDestination(db, p, d, index);
  }
  for (const h of accommodation)
    await db.run(
      "INSERT INTO accommodations(id,name,kind,latitude,longitude,data) VALUES($1,$2,$3,$4,$5,$6)",
      h.id,
      h.name,
      h.kind,
      ...h.coordinates,
      h,
    );
  await db.run("INSERT INTO catalog_releases VALUES($1,$2)", release, Date.now());
}
export const simplify = (value) =>
  normalize(value)
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
const extraAliases = {
  hampi: ["stone chariot"],
  chikkamagaluru: ["chikmagalur", "chikkamagalur", "chikmagaluru", "chikkamangaluru"],
  belur: ["belur", "halebidu", "halebeedu"],
  mysuru: ["mysore"],
  coorg: ["madikeri", "kodagu"],
  badami: ["vatapi"],
  pattadakal: ["pattadakallu"],
};
export async function indexGuide(db, p) {
  // Editorial search tags like "coffee" continue to match catalog search, but cannot become geographic origins.
  const editorialTags = new Set([
    "beach",
    "sea",
    "coast",
    "temple",
    "trek",
    "hill",
    "mountain",
    "coffee",
    "plantation",
    "palace",
    "dasara",
    "silk",
    "architecture",
    "heritage",
    "carving",
  ]);
  const names = [
    p.name,
    p.name.split(",")[0],
    p.id,
    p.kannada,
    ...p.aliases.filter((a) => !editorialTags.has(simplify(a))),
    ...(extraAliases[p.id] || []),
  ]
    .map(simplify)
    .filter(Boolean);
  await db.run("DELETE FROM destination_aliases WHERE destination_id=$1", p.id);
  await db.run(
    "INSERT INTO destination_aliases SELECT DISTINCT a,$1 FROM unnest($2::text[]) a",
    p.id,
    names,
  );
  await db.run("DELETE FROM guide_stops WHERE destination_id=$1", p.id);
  for (const s of p.nearby)
    await db.run(
      "INSERT INTO guide_stops(id,destination_id,name,alias,latitude,longitude,note) VALUES($1,$2,$3,$4,$5,$6,$7)",
      p.id + "~" + simplify(s.name).replaceAll(" ", "-"),
      p.id,
      s.name,
      simplify(s.name),
      ...s.coordinates,
      s.note,
    );
}
export async function storeDestination(db, p, d, position) {
  const terms = [
    p.name,
    p.kannada,
    d.name,
    d.id,
    ...d.aliases,
    p.region,
    p.categoryLabel,
    ...p.aliases,
    ...p.types,
  ]
    .map(normalize)
    .join(" | ");
  await db.run(
    "INSERT INTO destinations(id,district_id,name,region,category,rank,position,search_text,guide,latitude,longitude) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(id) DO UPDATE SET district_id=excluded.district_id,name=excluded.name,region=excluded.region,category=excluded.category,rank=excluded.rank,search_text=excluded.search_text,guide=excluded.guide,latitude=excluded.latitude,longitude=excluded.longitude",
    p.id,
    d.id,
    p.name,
    p.region,
    p.category,
    p.popularRank || 0,
    position,
    terms,
    p,
    ...p.coordinates,
  );
  await db.run("DELETE FROM destination_types WHERE destination_id=$1", p.id);
  await db.run(
    "INSERT INTO destination_types SELECT $1,t FROM unnest($2::text[]) t",
    p.id,
    p.types,
  );
  await indexGuide(db, p);
}
export async function getDestination(db, id) {
  return (await db.one("SELECT guide FROM destinations WHERE id=$1", id))?.guide || null;
}
export async function listDistricts(db, q = "") {
  const rows = await db.all(
    'SELECT d.*,count(p.id)::int AS "destinationCount" FROM districts d LEFT JOIN destinations p ON p.district_id=d.id GROUP BY d.id ORDER BY d.name',
  );
  return rows.filter((d) =>
    [d.name, d.id, ...d.aliases].some((s) => normalize(s).includes(normalize(q))),
  );
}
export async function getDistrict(db, key) {
  const q = normalize(key);
  return (
    (await db.one(
      'SELECT d.*, (SELECT count(*)::int FROM destinations p WHERE p.district_id=d.id) AS "destinationCount" FROM districts d WHERE id=$1 OR lower(name)=$1 OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(aliases) a WHERE lower(a)=$1) LIMIT 1',
      q,
    )) || null
  );
}
export async function listCatalog(
  db,
  {
    q = "",
    district = "all",
    category = "all",
    region = "all",
    popular = false,
    limit = 100,
    offset = 0,
  } = {},
) {
  const where = [],
    values = [];
  const param = (v) => "$" + values.push(v);
  if (q)
    where.push("p.search_text LIKE " + param("%" + normalize(q).replace(/[\\%_]/g, "\\$&") + "%"));
  if (district !== "all")
    where.push("p.district_id=" + param((await getDistrict(db, district))?.id || ""));
  if (region !== "all") where.push("lower(p.region)=" + param(normalize(region)));
  if (category !== "all") {
    const key = param(category);
    where.push(
      "(p.category=" +
        key +
        " OR EXISTS(SELECT 1 FROM destination_types t WHERE t.destination_id=p.id AND t.type=" +
        key +
        "))",
    );
  }
  if (popular) where.push("p.rank>0");
  const from = " FROM destinations p" + (where.length ? " WHERE " + where.join(" AND ") : "");
  const { n } = await db.one("SELECT count(*)::int n" + from, ...values);
  const rows = await db.all(
    "SELECT p.guide" +
      from +
      " ORDER BY " +
      (popular ? "p.rank," : "") +
      "p.position,p.id LIMIT " +
      param(Math.min(limit, 200)) +
      " OFFSET " +
      param(offset),
    ...values,
  );
  return { destinations: rows.map((r) => r.guide), total: n };
}
export async function localStays(db, [lat, lng], radius, _distance, kind = null) {
  const center = "ST_SetSRID(ST_MakePoint($1,$2),4326)::geography";
  const rows = await db.all(
    "SELECT data,ST_Distance(location," +
      center +
      ")/1000 km FROM accommodations WHERE ST_DWithin(location," +
      center +
      ",$3) AND ($4::text IS NULL OR kind=$4) ORDER BY km,id LIMIT 200",
    lng,
    lat,
    radius * 1000,
    kind,
  );
  return rows.map((r) => ({ ...r.data, distanceKm: r.km, offers: [] }));
}
