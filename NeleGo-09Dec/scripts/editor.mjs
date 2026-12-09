import { openDatabase } from "../backend/database.mjs";
const [, , action, raw] = process.argv,
  email = raw?.trim().toLowerCase();
if (!["grant", "revoke"].includes(action) || !email)
  throw Error("Usage: npm run editor -- grant|revoke account@example.com");
const db = await openDatabase();
try {
  const user = await db.one("SELECT id FROM users WHERE email=$1", email);
  if (!user) throw Error("Register the account in NeleGo first.");
  if (action === "grant")
    await db.run("INSERT INTO catalog_editors VALUES($1) ON CONFLICT DO NOTHING", user.id);
  else await db.run("DELETE FROM catalog_editors WHERE user_id=$1", user.id);
  console.log("Updated catalog editor access for " + email);
} finally {
  await db.close();
}
