import { Router } from "express";
import { getDestination, getDistrict, storeDestination, tourismTypes } from "../data/catalog.mjs";
import { transaction } from "../database.mjs";
import { requireUser, requireLocalJsonWrite } from "../middleware/visitor.mjs";
import { validCoordinates, safeWebsite } from "../services/stays/service.mjs";
class CatalogError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function string(value, label, max = 1800) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)
  )
    throw new CatalogError("Invalid " + label + ".");
  return value.trim();
}
function url(value, label) {
  const u = safeWebsite(value);
  if (!u || !u.startsWith("https://")) throw new CatalogError("Supply an HTTPS " + label + ".");
  return u;
}
function point(pair) {
  if (!Array.isArray(pair) || pair.length !== 2 || !validCoordinates(...pair))
    throw new CatalogError("Choose a map point in Karnataka.");
  return pair;
}
function list(value, limit, fn) {
  if (!Array.isArray(value) || value.length > limit) throw new CatalogError("Invalid list.");
  return value.map(fn);
}
function idOf(body) {
  const id = body?.id;
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{1,100}$/.test(id))
    throw new CatalogError("Choose a permanent lowercase slug.");
  return id;
}
async function guide(db, b) {
  const id = idOf(b),
    d = typeof b.districtId === "string" && (await getDistrict(db, b.districtId));
  if (!d) throw new CatalogError("Choose a known district.");
  if (!["ghats", "coast", "heritage"].includes(b.category))
    throw new CatalogError("Choose a display category.");
  const types = [
    ...new Set(
      list(b.types, 10, (t) => {
        if (!tourismTypes.includes(t)) throw new CatalogError("Unknown tourism type.");
        return t;
      }),
    ),
  ];
  if (!types.length) throw new CatalogError("Choose at least one type.");
  if (
    typeof b.image !== "string" ||
    !/^\/images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:webp|png|jpg|jpeg)$/.test(b.image)
  )
    throw new CatalogError("Use a local image in /images/.");
  const rank = b.popularRank ?? null;
  if (rank !== null && (!Number.isInteger(rank) || rank < 1 || rank > 100000))
    throw new CatalogError("Invalid editorial rank.");
  const p = {
    id,
    districtId: d.id,
    district: d.name,
    types,
    popularRank: rank,
    category: b.category,
    coordinates: point(b.coordinates),
    image: b.image,
    source: url(b.source, "source URL"),
    reviewedAt: new Date().toISOString().slice(0, 10),
  };
  for (const k of [
    "name",
    "region",
    "categoryLabel",
    "imageAlt",
    "tagline",
    "intro",
    "history",
    "season",
    "duration",
    "status",
    "statusNote",
    "access",
    "tip",
    "care",
  ])
    p[k] = string(b[k], k);
  p.kannada = b.kannada ? string(b.kannada, "Kannada name", 120) : "";
  p.aliases = list(b.aliases || [], 30, (v) => string(v, "alias", 120));
  p.culture = {
    title: string(b.culture?.title, "culture title"),
    text: string(b.culture?.text, "culture notes"),
  };
  p.food = list(b.food, 12, (v) => ({
    name: string(v?.name, "dish name"),
    description: string(v?.description, "dish notes"),
  }));
  p.nearby = list(b.nearby, 16, (v) => ({
    name: string(v?.name, "stop name"),
    note: string(v?.note, "stop note"),
    coordinates: point(v?.coordinates),
  }));
  if (b.heritageSource) p.heritageSource = url(b.heritageSource, "heritage source");
  if (b.coordinateSource) p.coordinateSource = url(b.coordinateSource, "coordinate source");
  return { p, d };
}
export function catalogAdminRoutes(db) {
  const r = Router();
  r.use(
    requireUser,
    async (req, res, next) =>
      (await db.one("SELECT 1 FROM catalog_editors WHERE user_id=$1", req.user.id))
        ? next()
        : res.status(403).json({ error: "Catalog editor access is required." }),
    (req, res, next) => (req.method === "GET" ? next() : requireLocalJsonWrite(req, res, next)),
  );
  const run = (fn) => async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof CatalogError) return res.status(e.status).json({ error: e.message });
      next(e);
    }
  };
  r.get(
    "/summary",
    run(async (_req, res) => {
      res.set("Cache-Control", "private, no-store");
      const summary = await db.one(`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER(WHERE COALESCE(c.status,'received')='received')::int AS received,
      COUNT(*) FILTER(WHERE c.status IN ('reviewing','follow_up'))::int AS active,
      COUNT(p.observation_id)::int AS photos,
      (SELECT COUNT(*)::int FROM destinations) AS guides
      FROM heritage_observations o LEFT JOIN conservation_cases c ON c.observation_id=o.id
      LEFT JOIN observation_photos p ON p.observation_id=o.id`);
      res.json(summary);
    }),
  );
  // An editor may change only the public visiting note, with optimistic concurrency.
  r.patch(
    "/guides/:id/visit",
    run(async (req, res) => {
      const note = string(req.body?.note, "visiting note", 900);
      const previous = string(req.body?.previous, "previous visiting note", 1800);
      const row = await db.one(
        `UPDATE destinations
      SET guide=guide || jsonb_build_object('statusNote',$2::text,'reviewedAt',$3::text)
      WHERE id=$1 AND trim(guide->>'statusNote')=$4 RETURNING guide->>'reviewedAt' AS "reviewedAt"`,
        req.params.id,
        note,
        new Date().toISOString().slice(0, 10),
        previous,
      );
      if (!row)
        throw new CatalogError(
          "This guide has changed. Reload the page to see the latest version.",
          409,
        );
      res.json({ note, ...row });
    }),
  );
  const remaining = async (db, id) =>
    (await db.one("SELECT count(*)::int AS n FROM destinations WHERE district_id=$1", id)).n;
  async function upsert(req, res) {
    const { p, d } = await guide(db, req.body);
    const editing = req.method === "PUT";
    if (editing && req.params.id !== p.id)
      throw new CatalogError("The destination ID is permanent.");
    await transaction(db, async (db) => {
      await db.run("SELECT pg_advisory_xact_lock(186318,3)");
      const original = await getDestination(db, p.id);
      if (editing && !original) throw new CatalogError("Unknown destination.", 404);
      if (!editing && original) throw new CatalogError("This destination ID already exists.", 409);
      if (
        original &&
        original.districtId !== d.id &&
        (await remaining(db, original.districtId)) === 1
      )
        throw new CatalogError("Add another destination in the original district first.", 409);
      const position =
        (await db.one("SELECT position FROM destinations WHERE id=$1", p.id))?.position ??
        (await db.one("SELECT COALESCE(MAX(position),-1)+1 AS n FROM destinations")).n;
      await storeDestination(db, p, d, position);
    });
    res.status(editing ? 200 : 201).json({ destination: p });
  }
  r.post("/destinations", run(upsert));
  r.put("/destinations/:id", run(upsert));
  r.delete(
    "/destinations/:id",
    run(async (req, res) => {
      await transaction(db, async (db) => {
        await db.run("SELECT pg_advisory_xact_lock(186318,3)");
        const p = await getDestination(db, req.params.id);
        if (!p) throw new CatalogError("Unknown destination.", 404);
        if (
          (await remaining(db, p.districtId)) <= 1 ||
          (await db.one(
            "SELECT 1 FROM saved_places WHERE destination_id=$1 UNION ALL SELECT 1 FROM heritage_observations WHERE destination_id=$2 LIMIT 1",
            p.id,
            p.id,
          ))
        )
          throw new CatalogError(
            "This guide is referenced by a visitor or is the district’s last guide.",
            409,
          );
        await db.run("DELETE FROM destinations WHERE id=$1", p.id);
      });
      res.status(204).end();
    }),
  );
  r.patch(
    "/districts/:id",
    run(async (req, res) => {
      const d = await getDistrict(db, req.params.id);
      if (!d) throw new CatalogError("Unknown district.", 404);
      const b = req.body || {};
      if (
        !Object.keys(b).length ||
        Object.keys(b).some((k) => !["description", "source"].includes(k))
      )
        throw new CatalogError("Choose district description or source.");
      await db.run(
        "UPDATE districts SET description=$1,source=$2 WHERE id=$3",
        b.description === undefined ? d.description : string(b.description, "description"),
        b.source === undefined ? d.source : url(b.source, "district source"),
        d.id,
      );
      res.json({ district: await getDistrict(db, d.id) });
    }),
  );
  async function property(req, res) {
    const b = req.body || {},
      id =
        "directory:" +
        idOf({ ...b, id: typeof b.id === "string" ? b.id.replace(/^directory:/, "") : b.id });
    if (!["hotel", "resort", "rooms", "pg", "homestay"].includes(b.kind))
      throw new CatalogError("Choose an accommodation type.");
    if (["price", "availability", "offers", "rating", "confirmation"].some((x) => x in b))
      throw new CatalogError("Live commercial fields belong to the approved partner feed.");
    if (req.method === "PUT" && req.params.id !== id)
      throw new CatalogError("The property ID is permanent.");
    const p = {
      id,
      name: string(b.name, "name", 160),
      kind: b.kind,
      coordinates: point(b.coordinates),
      address: string(b.address, "address", 240),
      source: string(b.source, "operator", 160),
      sourceUrl: url(b.sourceUrl, "operator source"),
      coordinateSource: url(b.coordinateSource, "map source"),
      facilities: list(b.facilities || [], 18, (v) => string(v, "facility", 80)),
      phone: b.phone ? string(b.phone, "phone", 50) : null,
      website: b.website ? url(b.website, "property website") : null,
      contactUrl: b.contactUrl ? url(b.contactUrl, "operator contact") : null,
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    if (b.osmId && /^(node|way|relation)\/\d+$/.test(b.osmId)) p.osmId = b.osmId;
    await transaction(db, async (db) => {
      await db.run("SELECT pg_advisory_xact_lock(186318,3)");
      const exists = await db.one("SELECT 1 FROM accommodations WHERE id=$1", id);
      if (req.method === "POST" && exists)
        throw new CatalogError("This property ID already exists.", 409);
      if (req.method === "PUT" && !exists) throw new CatalogError("Unknown property.", 404);
      await db.run(
        "INSERT INTO accommodations(id,name,kind,latitude,longitude,data) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,latitude=excluded.latitude,longitude=excluded.longitude,data=excluded.data",
        id,
        p.name,
        p.kind,
        ...p.coordinates,
        JSON.stringify(p),
      );
    });
    res.status(req.method === "POST" ? 201 : 200).json({ property: p });
  }
  r.post("/accommodations", run(property));
  r.put("/accommodations/:id", run(property));
  r.delete(
    "/accommodations/:id",
    run(async (req, res) => {
      if (!(await db.run("DELETE FROM accommodations WHERE id=$1", req.params.id)).rowCount)
        throw new CatalogError("Unknown directory property.", 404);
      res.status(204).end();
    }),
  );
  return r;
}
