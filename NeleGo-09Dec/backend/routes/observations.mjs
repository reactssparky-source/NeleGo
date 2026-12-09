import { reportPhoto } from "../services/report-photo.mjs";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { transaction, ownerLock } from "../database.mjs";
import { identifyVisitor, requireLocalJsonWrite } from "../middleware/visitor.mjs";
const states = ["reviewing", "follow_up", "closed", "duplicate"];
export const observationTopics = [
  "Structural damage or cracks",
  "Vandalism or graffiti",
  "Garbage accumulation",
  "Environmental deterioration",
  "Suspected illegal encroachment",
  "Damage to sculptures or inscriptions",
  "Living heritage or oral tradition",
  "Litter & waste",
  "Damage to a monument",
  "Accessibility information",
  "A local story or correction",
];
export function observationRoutes(db) {
  const r = Router();
  const isEditor = async (req) =>
    Boolean(
      req.user && (await db.one("SELECT 1 FROM catalog_editors WHERE user_id=$1", req.user.id)),
    );
  // Reports are private. Both the visitor log and editor queue are paginated.
  r.get("/log", identifyVisitor, async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const editor = await isEditor(req);
    const queue = req.query.scope === "queue";
    const offset = Number(req.query.offset || 0);
    const state = req.query.status || "all";
    if (queue && !editor) return res.status(403).json({ error: "Editor access required." });
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !["all", "received", ...states].includes(state)
    )
      return res.status(400).json({ error: "Invalid status or page." });
    const reports = await db.all(
      `SELECT o.id, o.destination_id AS "placeId", EXISTS(SELECT 1 FROM observation_photos p WHERE p.observation_id=o.id) AS "hasPhoto", d.name AS place, o.kind, o.message, o.created_at AS "createdAt",
       c.observed_on::text AS "observedOn", c.location_note AS location,
       COALESCE(c.status,'received') AS status, COALESCE(c.revision,0) AS revision,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('status',u.status,'note',u.note,'time',u.created_at) ORDER BY u.revision DESC)
         FROM conservation_updates u WHERE u.observation_id=o.id),'[]'::jsonb) AS history
       FROM heritage_observations o JOIN destinations d ON d.id=o.destination_id
       LEFT JOIN conservation_cases c ON c.observation_id=o.id
       WHERE ($1::boolean OR o.visitor_id=$2) AND ($3='all' OR COALESCE(c.status,'received')=$3)
       ORDER BY o.created_at DESC,o.id LIMIT 21 OFFSET $4`,
      queue,
      req.visitorId,
      state,
      offset,
    );
    res.json({ reports: reports.slice(0, 20), hasMore: reports.length > 20, editor });
  });
  r.get("/:id/photo", identifyVisitor, async (req, res) => {
    res.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    const row = await db.one(
      "SELECT p.image FROM observation_photos p JOIN heritage_observations o ON o.id=p.observation_id WHERE o.id=$1 AND (o.visitor_id=$2 OR $3::boolean)",
      req.params.id,
      req.visitorId,
      await isEditor(req),
    );
    if (!row) return res.status(404).json({ error: "Photo not found." });
    res.type("image/jpeg").send(row.image);
  });
  r.patch("/:id", requireLocalJsonWrite, async (req, res) => {
    if (!(await isEditor(req))) return res.status(403).json({ error: "Editor access required." });
    const { status, note, revision } = req.body || {};
    if (
      !states.includes(status) ||
      typeof note !== "string" ||
      note.trim().length < 4 ||
      note.length > 500 ||
      !Number.isSafeInteger(revision) ||
      revision < 0
    )
      return res.status(400).json({ error: "Choose a status and add a 4–500 character update." });
    const code = await transaction(db, async (tx) => {
      const id = req.params.id,
        now = Date.now();
      if (!(await tx.one("SELECT 1 FROM heritage_observations WHERE id=$1 FOR UPDATE", id)))
        return 404;
      await tx.run(
        "INSERT INTO conservation_cases(observation_id,updated_at) VALUES($1,$2) ON CONFLICT DO NOTHING",
        id,
        now,
      );
      const next = await tx.one(
        "UPDATE conservation_cases SET status=$2,revision=revision+1,updated_at=$3 WHERE observation_id=$1 AND revision=$4 RETURNING revision",
        id,
        status,
        now,
        revision,
      );
      if (!next) return 409;
      await tx.run(
        "INSERT INTO conservation_updates(observation_id,revision,editor_id,status,note,created_at) VALUES($1,$2,$3,$4,$5,$6)",
        id,
        next.revision,
        req.user.id,
        status,
        note.trim(),
        now,
      );
      return 200;
    });
    res.status(code).json(
      code === 200
        ? { status, revision: revision + 1 }
        : {
            error:
              code === 409
                ? "Another editor updated this report. Refresh the queue."
                : "Report not found.",
          },
    );
  });

  r.post("/", identifyVisitor, requireLocalJsonWrite, async (req, res) => {
    const { destinationId, kind, message } = req.body || {},
      clean = typeof message === "string" ? message.trim() : "";
    if (
      typeof destinationId !== "string" ||
      !observationTopics.includes(kind) ||
      clean.length < 15 ||
      clean.length > 1500
    )
      return res
        .status(400)
        .json({ error: "Choose a place and topic, and write 15–1,500 characters." });
    const observedOn = req.body.observedOn || null,
      location = req.body.location ?? "";
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    if (
      typeof location !== "string" ||
      location.length > 180 ||
      (observedOn !== null &&
        (typeof observedOn !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(observedOn) ||
          observedOn < "1900-01-01" ||
          observedOn > today ||
          !Number.isFinite(Date.parse(observedOn)) ||
          new Date(observedOn).toISOString().slice(0, 10) !== observedOn))
    )
      return res.status(400).json({
        error: "Enter a valid visit date through today and a location under 181 characters.",
      });
    const photo = await reportPhoto(req.body.photo);
    if (photo.error) return res.status(photo.status).json({ error: photo.error });
    const id = randomUUID();
    const status = await transaction(db, async (tx) => {
      await ownerLock(tx, req.visitorId);
      if (!(await tx.one("SELECT 1 FROM destinations WHERE id=$1 FOR KEY SHARE", destinationId)))
        return 400;
      if (
        (
          await tx.one(
            "SELECT count(*)::int AS n FROM heritage_observations WHERE visitor_id=$1 AND created_at>$2",
            req.visitorId,
            Date.now() - 3600000,
          )
        ).n >= 5
      )
        return 429;
      await tx.run(
        "INSERT INTO heritage_observations VALUES($1,$2,$3,$4,$5,$6)",
        id,
        req.visitorId,
        destinationId,
        kind,
        clean,
        Date.now(),
      );
      await tx.run(
        "INSERT INTO conservation_cases(observation_id,observed_on,location_note,updated_at) VALUES($1,$2,$3,$4)",
        id,
        observedOn,
        location.trim(),
        Date.now(),
      );
      if (photo.image)
        await tx.run(
          "INSERT INTO observation_photos(observation_id,image) VALUES($1,$2)",
          id,
          photo.image,
        );
      return 201;
    });
    if (status === 201) return res.status(201).json({ id, status: "received" });
    res.status(status).json({
      error:
        status === 429
          ? "You’ve shared five observations this hour. Please return a little later."
          : "Choose a destination from the guide.",
    });
  });
  return r;
}
