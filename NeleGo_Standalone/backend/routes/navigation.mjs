import { Router } from "express";
import { resolveOrigin, SpatialError } from "../services/spatial.mjs";
import { validCoordinates } from "../services/stays/service.mjs";
export function navigationRoutes(db, road) {
  const r = Router();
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
      const result = await road(a, b);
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
