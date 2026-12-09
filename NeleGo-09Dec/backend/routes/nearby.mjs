import { Router } from "express";
import { nearby, SpatialError } from "../services/spatial.mjs";
export function nearbyRoutes(db) {
  const router = Router();
  router.get("/", async (req, res) => {
    try {
      res.json(await nearby(db, req.query));
    } catch (e) {
      if (e instanceof SpatialError) return res.status(e.status).json({ error: e.message });
      throw e;
    }
  });
  return router;
}
