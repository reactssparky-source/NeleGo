import { Router } from "express";
import { PlanError } from "../services/itineraries.mjs";
import { makeJourney, editJourney } from "../services/journeys.mjs";
import { readTrip, readMemory, saveTrip, savedIds } from "../services/chat/memory.mjs";
import { createReservation } from "../services/chat/quota.mjs";
import { identifyVisitor, requireLocalJsonWrite } from "../middleware/visitor.mjs";
export function itineraryRoutes(db, { env = process.env, fetcher = fetch } = {}, road) {
  const r = Router(),
    reserve = createReservation(db);
  r.use(identifyVisitor);
  r.get("/current", async (req, res) => {
    await readMemory(db, req.visitorId);
    const t = await readTrip(db, req.visitorId);
    if (!t) return res.status(404).json({ error: "No saved itinerary yet." });
    res.json({ revision: t.revision, ...t.plan });
  });
  function handle(fn) {
    return async (req, res, next) => {
      try {
        await fn(req, res);
      } catch (e) {
        if (e instanceof PlanError || e.status === 409)
          return res.status(e.status || 400).json({ error: e.message });
        next(e);
      }
    };
  }
  r.post(
    "/",
    requireLocalJsonWrite,
    handle(async (req, res) => {
      const owner = req.visitorId,
        revision = (await readTrip(db, owner))?.revision || 0,
        b = req.body || {};
      const keys = [
        "days",
        "budgetINR",
        "partySize",
        "destinationId",
        "district",
        "districts",
        "originId",
        "startDate",
        "interests",
        "pace",
        "style",
        "transport",
        "accommodation",
        "specialRequirements",
        "preferences",
        "useAI",
      ];
      const prefs = Object.fromEntries(keys.filter((k) => k in b).map((k) => [k, b[k]]));
      prefs.savedIds = await savedIds(db, owner);
      const plan = await makeJourney(db, prefs, {
        road,
        env,
        fetcher,
        reserve: () => reserve(owner),
      });
      res.json({ ...plan, revision: await saveTrip(db, owner, revision, prefs, plan) });
    }),
  );
  r.patch(
    "/current",
    requireLocalJsonWrite,
    handle(async (req, res) => {
      const owner = req.visitorId,
        t = await readTrip(db, owner);
      if (!t) return res.status(404).json({ error: "No saved itinerary yet." });
      if (req.body?.revision !== t.revision)
        return res
          .status(409)
          .json({ error: "Reload the current itinerary to edit this version." });
      const op = req.body?.operation;
      if (
        !op ||
        !["duration", "origin", "cheaper", "remove-adventure", "add", "replace"].includes(
          op.action,
        ) ||
        (op.budget != null &&
          (!Number.isInteger(op.budget) || op.budget < 1 || op.budget > 10000000)) ||
        (op.types != null &&
          (!Array.isArray(op.types) ||
            op.types.length > 10 ||
            op.types.some((t) => !tourismTypes.includes(t)))) ||
        (op.index != null && (!Number.isInteger(op.index) || op.index < 0 || op.index > 27))
      )
        throw new PlanError("Invalid itinerary operation.");
      const prefs = { ...t.preferences },
        plan = await editJourney(db, t, op, prefs, road);
      res.json({ ...plan, revision: await saveTrip(db, owner, t.revision, prefs, plan) });
    }),
  );
  return r;
}
import { tourismTypes } from "../data/catalog.mjs";
