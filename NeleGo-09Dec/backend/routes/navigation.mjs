import { localMap } from "../services/roads/index.mjs";
import { Router } from "express";
import { resolveOrigin, SpatialError } from "../services/spatial.mjs";
import { validCoordinates } from "../services/stays/service.mjs";
export function navigationRoutes(db, road) {
  const r = Router();
  r.get("/search", async (req, res) => {
    const { q, lat, lng } = req.query;
    if (
      typeof q !== "string" ||
      q.trim().length < 2 ||
      q.length > 90 ||
      typeof lat !== "string" ||
      typeof lng !== "string" ||
      !validCoordinates(+lat, +lng)
    )
      return res.status(400).json({ error: "Choose a search term and map centre." });
    const localNames = new Map([
      ["mysuru zoo", "Sri Chamarajendra Zoological Garden"],
      ["mysore zoo", "Sri Chamarajendra Zoological Garden"],
      ["bangalore", "Bengaluru"],
      ["mangalore", "Mangaluru"],
    ]);
    const term = localNames.get(q.trim().toLowerCase()) || q.trim();
    const rows = await db.all(
      `WITH results AS (
      SELECT id,name,latitude,longitude,'destination' kind,location FROM destinations
      UNION ALL SELECT id,name,latitude,longitude,'landmark',location FROM guide_stops
      UNION ALL SELECT id,name,latitude,longitude,kind,location FROM accommodations
      UNION ALL SELECT id,name,latitude,longitude,category,location FROM osm_places WHERE alias<>''
    )
    SELECT name,latitude,longitude,kind,
      ST_Distance(location,ST_SetSRID(ST_MakePoint($2,$3),4326)::geography)/1000 AS km
    FROM results WHERE strpos(lower(name),lower($1))>0
    ORDER BY lower(name)=lower($1) DESC, strpos(lower(name),lower($1))=1 DESC, km, name,id LIMIT 20`,
      term,
      +lng,
      +lat,
    );
    res.json(
      rows.map((r) => ({
        name: r.name,
        category: r.kind,
        coordinates: [r.latitude, r.longitude],
        km: r.km,
      })),
    );
  });
  r.get("/background", async (req, res) => {
    const values = ["s", "w", "n", "e", "z"].map((k) =>
      typeof req.query[k] === "string" && req.query[k].trim() ? Number(req.query[k]) : NaN,
    );
    const [s, w, n, e, z] = values;
    if (
      !values.every(Number.isFinite) ||
      !Number.isInteger(z) ||
      z < 5 ||
      z > 19 ||
      s >= n ||
      w >= e ||
      n > 90 ||
      s < -90 ||
      w < -180 ||
      e > 180 ||
      n - s > 40 ||
      e - w > 90
    )
      return res.sendStatus(400);
    const box = [Math.max(11.3, s), Math.max(73.9, w), Math.min(18.7, n), Math.min(78.8, e), z];
    if (box[0] >= box[2] || box[1] >= box[3]) return res.json({});
    const layers = await localMap("background", ...box);
    res
      .set("Cache-Control", "public, max-age=86400")
      .status(layers.status ? 503 : 200)
      .json(layers);
  });
  r.get("/", async (req, res) => {
    try {
      async function endpoint(side) {
        const name = req.query[side];
        const lat = req.query[side + "Lat"],
          lng = req.query[side + "Lng"];
        if (name !== undefined) {
          if (typeof name !== "string" || lat !== undefined || lng !== undefined)
            throw new SpatialError("Choose one place per endpoint.");
          return resolveOrigin(db, name);
        }
        if (
          ![lat, lng].every(
            (n) => typeof n === "string" && n.trim() && Number.isFinite(Number(n)),
          ) ||
          !validCoordinates(+lat, +lng)
        )
          throw new SpatialError("Choose a map point in Karnataka.");
        return { id: "map-point-" + side, coordinates: [+lat, +lng] };
      }
      const [a, b] = await Promise.all([endpoint("from"), endpoint("to")]);
      if (a.id !== b.id && a.coordinates.every((n, i) => n === b.coordinates[i]))
        return res.json({
          status: "same_point",
          distanceKm: 0,
          durationMinutes: 0,
          straightLineKm: 0,
          geometry: null,
        });
      if (a.id === b.id) throw new SpatialError("Choose two different map places.");
      let result = await road(a, b);
      if (
        req.query.preview === "1" &&
        (["busy", "unconfigured", "unavailable"].includes(result.status) ||
          result.snapMeters?.some((n) => n > 7400))
      ) {
        const preview = await localMap("route", a.coordinates, b.coordinates);
        result = { ...result, geometry: null, distanceKm: null, durationMinutes: null, ...preview };
      }
      if (result.status === "busy") res.set("Retry-After", "2");
      res
        .status(
          result.status === "busy"
            ? 429
            : ["unavailable", "unconfigured"].includes(result.status)
              ? 503
              : 200,
        )
        .json(result);
    } catch (e) {
      if (e instanceof SpatialError) return res.status(e.status).json({ error: e.message });
      throw e;
    }
  });
  return r;
}
