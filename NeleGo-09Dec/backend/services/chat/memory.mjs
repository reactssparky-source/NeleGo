import { validateTrip } from "../validate-trip.mjs";
import { transaction, ownerLock } from "../../database.mjs";
const cutoff = () => Date.now() - 30 * 86400000;
export async function readMemory(db, owner) {
  return (
    (
      await db.one(
        "SELECT context FROM travel_memory WHERE owner=$1 AND (owner LIKE 'u:%' OR updated_at>$2)",
        owner,
        cutoff(),
      )
    )?.context || {}
  );
}
export async function remember(db, owner, patch) {
  // Merge the specific keys supplied by this request under a row lock.
  return transaction(db, async (tx) => {
    await ownerLock(tx, owner);
    const value = await readMemory(tx, owner);
    if (patch.preferences)
      patch = { ...patch, preferences: { ...value.preferences, ...patch.preferences } };
    const context = { ...value, ...patch };
    await tx.run(
      "INSERT INTO travel_memory VALUES($1,$2,$3) ON CONFLICT(owner) DO UPDATE SET context=excluded.context,updated_at=excluded.updated_at",
      owner,
      context,
      Date.now(),
    );
    return context;
  });
}
export async function readTrip(db, owner) {
  const r = await db.one(
    "SELECT revision,preferences,document FROM current_itineraries WHERE owner=$1 AND (owner LIKE 'u:%' OR updated_at>$2)",
    owner,
    cutoff(),
  );
  return r ? { revision: r.revision, preferences: r.preferences, plan: r.document } : null;
}
export async function saveTrip(db, owner, revision, preferences, plan) {
  validateTrip(plan);
  return transaction(db, async (tx) => {
    await ownerLock(tx, owner);
    const r = await readTrip(tx, owner);
    if ((r?.revision || 0) !== revision) {
      const e = Error("This trip changed in another tab. Open the latest itinerary and try again.");
      e.status = 409;
      throw e;
    }
    await tx.run(
      "INSERT INTO current_itineraries VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner) DO UPDATE SET revision=excluded.revision,preferences=excluded.preferences,document=excluded.document,updated_at=excluded.updated_at",
      owner,
      revision + 1,
      preferences,
      plan,
      Date.now(),
    );
    return revision + 1;
  });
}
export async function clearMemory(db, owner) {
  await transaction(db, async (tx) => {
    await ownerLock(tx, owner);
    await tx.run("DELETE FROM travel_memory WHERE owner=$1", owner);
    await tx.run("DELETE FROM current_itineraries WHERE owner=$1", owner);
  });
}
export async function savedIds(db, owner) {
  return (
    await db.all(
      "SELECT destination_id FROM saved_places WHERE visitor_id=$1 ORDER BY created_at DESC LIMIT 60",
      owner,
    )
  ).map((r) => r.destination_id);
}
export async function claimTrip(tx, guest, owner) {
  for (const table of ["travel_memory", "current_itineraries"]) {
    await tx.run(
      "UPDATE " +
        table +
        " SET owner=$1 WHERE owner=$2 AND updated_at>$3 AND NOT EXISTS (SELECT 1 FROM " +
        table +
        " WHERE owner=$1)",
      owner,
      guest,
      cutoff(),
    );
    await tx.run("DELETE FROM " + table + " WHERE owner=$1", guest);
  }
}
