import { openDatabase } from "../backend/database.mjs";
const db = await openDatabase({ migrate: true });
await db.close();
console.log("PostgreSQL migrations and the editorial catalog are up to date.");
