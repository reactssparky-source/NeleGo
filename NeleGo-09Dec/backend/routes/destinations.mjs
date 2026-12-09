import { Router } from "express";
import {
  getDestination,
  listCatalog,
  getDistrict,
  listDistricts,
  tourismTypes,
} from "../data/catalog.mjs";
import { nearby as spatialNearby } from "../services/spatial.mjs";
function text(object, key, fallback, max = 120) {
  const v = object[key] ?? fallback;
  if (typeof v !== "string" || v.length > max) throw Error("Invalid " + key);
  return v.trim() || fallback;
}
function integer(value, fallback, min, max) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value) || +value < min || +value > max)
    throw Error("Invalid page size or offset");
  return +value;
}
function filters(q) {
  const category = text(q, "category", "all");
  const popular = text(q, "popular", "false");
  if (
    ![...tourismTypes, "all", "ghats", "coast", "heritage"].includes(category) ||
    !["true", "false"].includes(popular)
  )
    throw Error("Unknown category or popular filter");
  return {
    q: text(q, "q", ""),
    district: text(q, "district", "all"),
    region: text(q, "region", "all"),
    category,
    popular: popular === "true",
    limit: integer(q.limit, undefined, 1, 200),
    offset: integer(q.offset, 0, 0, 100000),
  };
}
export function destinationRoutes(db) {
  const router = Router();
  function search(forcePopular) {
    return async (req, res) => {
      try {
        const f = filters(req.query);
        if (forcePopular) f.popular = true;
        res.json({ ...(await listCatalog(db, f)), reviewedAt: "2026-12-04" });
      } catch (e) {
        if (e.code) throw e;
        res.status(400).json({ error: e.message });
      }
    };
  }
  router.get("/", search(false));
  router.get("/popular", search(true));
  router.get("/:id/nearby", async (req, res) => {
    const p = await getDestination(db, req.params.id);
    if (!p) return res.status(404).json({ error: "Unknown destination." });
    const radius = Number(req.query.radiusKm ?? 50);
    if (!Number.isFinite(radius) || radius <= 0 || radius > 500)
      return res.status(400).json({ error: "Choose a radius of up to 500 km." });
    const result = await spatialNearby(db, {
      origin: p.id,
      radiusKm: radius,
      kind: "destination",
      limit: 100,
    });
    const nearby = result.items;
    res.json({ nearby, distanceType: "straight-line", guideStops: p.nearby });
  });
  router.get("/:id", async (req, res) => {
    const destination = await getDestination(db, req.params.id);
    if (!destination) return res.status(404).json({ error: "We couldn’t find that destination." });
    res.json({ destination, reviewedAt: destination.reviewedAt });
  });
  return router;
}
export function districtRoutes(db) {
  const router = Router();
  router.get("/", async (req, res) => {
    try {
      const districts = await listDistricts(db, text(req.query, "q", ""));
      res.json({ districts, total: districts.length });
    } catch (e) {
      if (e.code) throw e;
      res.status(400).json({ error: e.message });
    }
  });
  router.get("/:id", async (req, res) => {
    const district = await getDistrict(db, req.params.id);
    if (!district) return res.status(404).json({ error: "Unknown district." });
    const list = (await listCatalog(db, { district: district.id })).destinations;
    res.json({
      district,
      destinations: list,
      popular: list.filter((p) => p.popularRank).sort((a, b) => a.popularRank - b.popularRank),
    });
  });
  return router;
}
