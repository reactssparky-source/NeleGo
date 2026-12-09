import { Router } from "express";
import { identifyVisitor, requireLocalJsonWrite } from "../middleware/visitor.mjs";
import { transaction, ownerLock } from "../database.mjs";
export function savedPlaceRoutes(db) {
  const router = Router();
  router.use(identifyVisitor);
  router.get("/", async (req, res) => {
    const rows = await db.all(
      "SELECT d.id,d.guide FROM saved_places s JOIN destinations d ON d.id=s.destination_id WHERE visitor_id=$1 ORDER BY created_at,d.id",
      req.visitorId,
    );
    res.json({ ids: rows.map((r) => r.id), destinations: rows.map((r) => r.guide) });
  });
  async function change(req, res) {
    const id = req.body?.destinationId,
      saved = req.method === "POST";
    const found =
      typeof id === "string" &&
      (await transaction(db, async (tx) => {
        await ownerLock(tx, req.visitorId);
        if (!(await tx.one("SELECT 1 FROM destinations WHERE id=$1 FOR KEY SHARE", id)))
          return false;
        if (saved)
          await tx.run(
            "INSERT INTO saved_places VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
            req.visitorId,
            id,
            Date.now(),
          );
        else
          await tx.run(
            "DELETE FROM saved_places WHERE visitor_id=$1 AND destination_id=$2",
            req.visitorId,
            id,
          );
        return true;
      }));
    if (!found) return res.status(400).json({ error: "Choose a destination from the guide." });
    res.json({ saved, destinationId: id });
  }
  router.post("/", requireLocalJsonWrite, change);
  router.delete("/", requireLocalJsonWrite, change);
  return router;
}
