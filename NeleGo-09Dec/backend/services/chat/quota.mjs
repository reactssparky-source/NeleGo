import { transaction } from "../../database.mjs";
export const cleanUsage = "DELETE FROM chat_usage WHERE created_at < $1";
export const reserveUsage =
  "INSERT INTO chat_usage(visitor_id,created_at) SELECT $1,$2 WHERE (SELECT count(*) FROM chat_usage WHERE created_at>=$3)<100 AND (SELECT count(*) FROM chat_usage WHERE visitor_id=$1 AND created_at>=$4)<8";
export function quotaParameters(visitorId, now = Date.now()) {
  return { dayAgo: now - 86400000, reserve: [visitorId, now, now - 86400000, now - 600000] };
}
export function createReservation(db) {
  return (visitor, now) =>
    transaction(db, async (tx) => {
      const p = quotaParameters(visitor, now);
      await tx.run("SELECT pg_advisory_xact_lock(186318,2)");
      await tx.run(cleanUsage, p.dayAgo);
      return (await tx.run(reserveUsage, ...p.reserve)).rowCount === 1;
    });
}
