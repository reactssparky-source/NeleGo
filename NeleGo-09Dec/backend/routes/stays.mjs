import { Router } from "express";
import { findStays, readSearch, SearchError, distanceKm } from "../services/stays/service.mjs";
import { getDestination, listCatalog, localStays } from "../data/catalog.mjs";
function price(params, key) {
  const raw = params.get(key);
  if (raw === null || raw === "") return null;
  if (!/^\d{1,9}$/.test(raw)) throw new SearchError("Enter whole rupees for the stay total.");
  return Number(raw);
}
export function stayRoutes(db, { env = process.env, fetcher = fetch } = {}) {
  const r = Router();
  r.get("/", async (req, res) => {
    try {
      const params = new URL(req.originalUrl, "http://localhost").searchParams;
      const id = params.get("destinationId") || params.get("destination");
      if (id) {
        const found =
          (await getDestination(db, id)) ||
          (await listCatalog(db, { q: id })).destinations.find(
            (p) => p.name.toLowerCase() === id.toLowerCase(),
          );
        if (!found) throw new SearchError("Unknown destination.", 404);
        params.set("lat", found.coordinates[0]);
        params.set("lng", found.coordinates[1]);
        params.set("label", found.name);
        if (!params.has("checkin") && !params.has("checkout")) {
          const today = Date.now() + 330 * 60000;
          params.set("checkin", new Date(today + 86400000).toISOString().slice(0, 10));
          params.set("checkout", new Date(today + 2 * 86400000).toISOString().slice(0, 10));
        }
      }
      const search = readSearch(params);
      const min = price(params, "minPrice"),
        max = price(params, "maxPrice"),
        kind = params.get("kind") || "all";
      if (
        !["all", "hotel", "resort", "homestay", "rooms", "pg"].includes(kind) ||
        (min !== null && max !== null && min > max)
      )
        throw new SearchError("Check the accommodation type and price range.");
      search.kind = kind;
      const directory = await localStays(
        db,
        [search.lat, search.lng],
        search.radius,
        distanceKm,
        kind === "all" ? null : kind,
      );
      const opts = { env, fetcher, directory, catalogOnly: params.get("catalogOnly") === "true" };
      const result = await findStays(search, opts);
      let properties = result.properties;
      if (kind !== "all") properties = properties.filter((p) => p.kind === kind);
      if (min !== null || max !== null)
        properties = properties
          .map((p) => ({
            ...p,
            offers: p.offers.filter((o) => o.total >= (min ?? 0) && o.total <= (max ?? Infinity)),
          }))
          .filter((p) => p.offers.length);
      res.json({
        ...result,
        properties,
        priceBasis: "INR total for the requested stay",
        distanceType: "straight-line",
        filters: { minPrice: min, maxPrice: max, kind },
      });
    } catch (e) {
      if (e instanceof SearchError) return res.status(e.status).json({ error: e.message });
      throw e;
    }
  });
  r.get("/:id", async (req, res) => {
    const row = await db.one("SELECT data FROM accommodations WHERE id=$1", req.params.id);
    if (!row) return res.status(404).json({ error: "Unknown directory property." });
    res.json({ property: { ...row.data, offers: [] } });
  });
  return r;
}
