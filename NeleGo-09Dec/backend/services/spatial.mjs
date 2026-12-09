import { simplify } from "../data/catalog.mjs";
export const stayTypes = ["hotel", "resort", "homestay", "rooms", "pg"];
export class SpatialError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const kinds = ["all", "destination", "landmark", "stay", "poi"];
const stopType =
  "CASE WHEN s.name ~* '\\m(temple|mandir|basadi|devasthana)\\M' THEN 'temple' WHEN s.name ~* '\\m(falls|waterfall)\\M' THEN 'waterfall' WHEN s.name ~* '\\mbeach\\M' THEN 'beach' WHEN s.name ~* '\\mfort\\M' THEN 'fort' WHEN s.name ~* '\\mpalace\\M' THEN 'palace' WHEN s.name ~* '\\mgardens?\\M' THEN 'garden' ELSE 'landmark' END";
export async function resolveOrigin(db, input) {
  if (typeof input !== "string" || !input.trim() || input.length > 180)
    throw new SpatialError("Choose a named place or a map point.");
  const key = input.trim(),
    alias = simplify(key);
  const rows = await db.all(
    "SELECT * FROM (" +
      "SELECT p.id,p.name,p.latitude,p.longitude,'destination' kind,p.id AS parent,CASE WHEN p.id=lower($1) THEN 0 WHEN lower(p.name)=lower($1) THEN 1 ELSE 2 END priority FROM destinations p JOIN destination_aliases a ON a.destination_id=p.id WHERE a.alias=$2 UNION ALL " +
      "SELECT id,name,latitude,longitude,'landmark',destination_id,CASE WHEN id=$1 THEN 0 ELSE 1 END FROM guide_stops WHERE id=$1 OR alias=$2 UNION ALL " +
      "SELECT id,name,latitude,longitude,'stay',NULL,CASE WHEN id=$1 THEN 0 ELSE 1 END FROM accommodations WHERE id=$1 OR lower(name)=lower($1) UNION ALL SELECT id,name,latitude,longitude,'poi',NULL,CASE WHEN id=$1 THEN 0 ELSE 3 END FROM osm_places WHERE id=$1 OR (alias=$2 AND alias<>'')) x ORDER BY priority,CASE WHEN kind='destination' THEN 0 ELSE 1 END,id LIMIT 12",
    key,
    alias,
  );
  if (!rows.length)
    throw new SpatialError(
      "That origin is outside the mapped directory. Choose a map point or use a listed name.",
      404,
    );
  const r = rows[0],
    tied = rows.filter(
      (s) =>
        s.priority === r.priority &&
        (Math.abs(s.latitude - r.latitude) > 0.0003 ||
          Math.abs(s.longitude - r.longitude) > 0.0003),
    );
  if (tied.length)
    throw new SpatialError(
      "Several places match. Choose a more specific map entry or use its ID.",
      409,
    );
  return {
    id: r.id,
    kind: r.kind,
    name: r.name,
    coordinates: [r.latitude, r.longitude],
    guideId: r.parent,
  };
}
function number(raw, label, min, max, integer = false) {
  if (
    (typeof raw !== "string" && typeof raw !== "number") ||
    String(raw).trim() === "" ||
    !Number.isFinite(Number(raw)) ||
    Number(raw) < min ||
    Number(raw) > max ||
    (integer && !Number.isInteger(Number(raw)))
  )
    throw new SpatialError(
      "Invalid " + label + ". Choose a value from " + min + " to " + max + ".",
    );
  return Number(raw);
}
export async function nearby(db, query) {
  const { origin: label, lat, lng, kind = "all", category = "all" } = query;
  const radiusKm = number(query.radiusKm ?? 1, "radius in kilometres", 0.001, 500),
    limit = number(query.limit ?? 30, "page size", 1, 100, true),
    offset = number(query.offset ?? 0, "offset", 0, 10000, true);
  if (
    !kinds.includes(kind) ||
    typeof category !== "string" ||
    !/^[a-z][a-z0-9-]{0,47}$/.test(category)
  )
    throw new SpatialError("Choose a listed place type or category.");
  if (label !== undefined && (lat !== undefined || lng !== undefined))
    throw new SpatialError("Choose one origin.");
  const origin =
    label !== undefined
      ? await resolveOrigin(db, label)
      : {
          id: null,
          kind: "point",
          name: "Selected map point",
          coordinates: [number(lat, "latitude", -90, 90), number(lng, "longitude", -180, 180)],
        };
  const search = query.q ?? "";
  if (typeof search !== "string" || search.length > 100)
    throw new SpatialError("Use a shorter place name.");
  const center = "ST_SetSRID(ST_MakePoint($1,$2),4326)::geography";
  const args = [origin.coordinates[1], origin.coordinates[0], radiusKm * 1000];
  const add = (v) => "$" + args.push(v);
  const branches = [];
  function branch(type, table, cols, filters) {
    if (kind !== "all" && kind !== type) return;
    const constraints = [
      "ST_DWithin(s.location," + center + ",$3::float8+0.000001)",
      "ST_Distance(s.location," + center + ")<=$3::float8",
      ...filters(),
    ];
    if (search.trim())
      constraints.push("strpos(lower(s.name)," + add(search.trim().toLowerCase()) + ")>0");
    if (origin.id && origin.kind === type) constraints.push("s.id<>" + add(origin.id));
    // When a visitor searches from a pin, do not return that pin as its own neighbour.
    if (query.excludeCenter === "true")
      constraints.push("ST_Distance(s.location," + center + ")>1");
    branches.push(
      "SELECT s.id,s.name,s.latitude,s.longitude,'" +
        type +
        "' AS kind," +
        cols +
        ",ST_Distance(s.location," +
        center +
        ") AS meters FROM " +
        table +
        " s WHERE " +
        constraints.join(" AND "),
    );
  }
  branch(
    "destination",
    "destinations",
    "s.id AS parent,s.district_id,s.category,s.guide->>'source' AS source",
    () => {
      if (category === "all") return [];
      const key = add(category);
      return [
        "(s.category=" +
          key +
          " OR EXISTS(SELECT 1 FROM destination_types t WHERE t.destination_id=s.id AND t.type=" +
          key +
          "))",
      ];
    },
  );
  branch(
    "landmark",
    "guide_stops",
    "s.destination_id AS parent,NULL AS district_id," + stopType + " AS category,NULL AS source",
    () => (category === "all" ? [] : [stopType + "=" + add(category)]),
  );
  branch(
    "stay",
    "accommodations",
    "NULL AS parent,NULL AS district_id,s.kind AS category,s.data->>'sourceUrl' AS source",
    () => (category === "all" ? [] : ["s.kind=" + add(category)]),
  );
  const groups = new Map([
    ["medical", ["hospital", "clinic", "dental"]],
    ["medicines", ["pharmacy", "medical-store"]],
    ["transit", ["rail", "bus-stop", "bus-station", "taxi"]],
    ["essentials", ["grocery", "market", "bakery"]],
    ["locality", ["city", "town", "village", "neighbourhood", "suburb"]],
  ]);
  branch("poi", "osm_places", "NULL AS parent,NULL AS district_id,s.category,s.source", () =>
    category === "all"
      ? []
      : groups.has(category)
        ? ["s.category=ANY(" + add(groups.get(category)) + "::text[])"]
        : category === "historical"
          ? ["s.category IN ('historical','fort','palace')"]
          : ["s.category=" + add(category)],
  );
  const sql =
    "SELECT * FROM (SELECT DISTINCT ON (lower(name),latitude,longitude) * FROM (" +
    branches.join(" UNION ALL ") +
    ") raw ORDER BY lower(name),latitude,longitude,kind,id) matches ORDER BY meters,kind,id LIMIT " +
    add(limit + 1) +
    " OFFSET " +
    add(offset);
  const rows = await db.all(sql, ...args);
  const items = rows.slice(0, limit).map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    category: r.category,
    guideId: r.parent,
    district: r.district_id,
    coordinates: [r.latitude, r.longitude],
    distanceKm: r.meters / 1000,
    source: r.source,
  }));
  return {
    origin,
    radiusKm,
    distanceType: "straight-line",
    items,
    hasMore: rows.length > limit,
    offset,
    limit,
  };
}
