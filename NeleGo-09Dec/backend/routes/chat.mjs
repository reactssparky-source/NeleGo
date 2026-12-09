import { radiusAnswer } from "../services/chat/radius.mjs";
import { Router } from "express";
import { getDestination, tourismTypes, getDistrict } from "../data/catalog.mjs";
import { identifyVisitor, requireLocalJsonWrite } from "../middleware/visitor.mjs";
import { ChatInputError, hasAI, readChat } from "../services/chat/service.mjs";
import { hasGroq } from "../services/chat/groq.mjs";
import { createReservation } from "../services/chat/quota.mjs";
import { concierge } from "../services/chat/concierge.mjs";
import { readMemory, readTrip, remember, clearMemory } from "../services/chat/memory.mjs";
import { PlanError } from "../services/itineraries.mjs";
import { SearchError } from "../services/stays/service.mjs";
export function chatRoutes(
  db,
  { env = process.env, fetcher = fetch } = {},
  road,
  staysOptions = {},
) {
  const r = Router(),
    take = createReservation(db);
  r.get("/", (_req, res) => res.json({ openAI: hasAI(env), groq: hasGroq(env) }));
  r.get("/context", identifyVisitor, async (req, res) => {
    const m = await readMemory(db, req.visitorId),
      t = await readTrip(db, req.visitorId);
    res.json({
      preferences: m.preferences || {},
      lastPlaces: m.lastPlaces || [],
      itinerary: t ? { revision: t.revision, plan: t.plan } : null,
    });
  });
  r.delete("/context", requireLocalJsonWrite, identifyVisitor, async (req, res) => {
    if (req.query.scope === "conversation")
      await remember(db, req.visitorId, {
        lastPlaces: [],
        lastComparison: [],
        lastMapId: null,
        lastTopic: null,
        pendingOrigin: false,
      });
    else await clearMemory(db, req.visitorId);
    res.status(204).end();
  });
  r.patch("/preferences", requireLocalJsonWrite, identifyVisitor, async (req, res) => {
    const b = req.body || {},
      enums = {
        pace: ["slow", "standard"],
        style: ["family", "solo", "group"],
        transport: ["rail", "car", "bus", "walk", "mixed"],
        accommodation: ["hotel", "resort", "homestay", "rooms", "pg"],
      };
    const allowed = Object.keys(enums).concat([
      "budgetINR",
      "partySize",
      "days",
      "originId",
      "preferredDistrict",
      "interests",
    ]);
    if (
      !Object.keys(b).length ||
      (
        await Promise.all(
          Object.entries(b).map(
            async ([k, v]) =>
              !allowed.includes(k) ||
              (v != null &&
                (enums[k]
                  ? !enums[k].includes(v)
                  : k === "interests"
                    ? !Array.isArray(v) || v.length > 10 || v.some((t) => !tourismTypes.includes(t))
                    : k === "originId"
                      ? typeof v !== "string" || !(await getDestination(db, v))
                      : k === "preferredDistrict"
                        ? typeof v !== "string" || !(await getDistrict(db, v))
                        : !Number.isInteger(v) ||
                          v < 1 ||
                          v > { budgetINR: 10000000, partySize: 12, days: 14 }[k])),
          ),
        )
      ).some(Boolean)
    )
      return res.status(400).json({ error: "Choose valid travel preferences." });
    const { preferences } = await remember(db, req.visitorId, { preferences: b });
    res.json({ preferences });
  });
  r.post("/", requireLocalJsonWrite, identifyVisitor, async (req, res, next) => {
    try {
      const id = req.body?.destinationId,
        selected = typeof id === "string" ? await getDestination(db, id) : null;
      const input = readChat(req.body, selected ? [selected] : []),
        memory = await readMemory(db, req.visitorId);
      const spatial = await radiusAnswer(db, input, memory, req.visitorId);
      if (spatial) return res.json(spatial);
      let reserved;
      const reserve = () => (reserved ??= take(req.visitorId));
      const answer = await concierge(db, input, {
        owner: req.visitorId,
        user: req.user,
        road,
        env,
        fetcher,
        reserve,
        staysOptions,
        selectionChanged:
          Boolean(req.body?.mapChanged) || Boolean(memory.lastMapId && id !== memory.lastMapId),
      });
      res.json(answer);
    } catch (e) {
      if (
        e instanceof ChatInputError ||
        e instanceof PlanError ||
        e instanceof SearchError ||
        e.status === 409
      )
        return res.status(e.status || 400).json({ error: e.message });
      next(e);
    }
  });
  return r;
}
