import { open, unlink } from "node:fs/promises";
import { spawn } from "node:child_process";
const target = process.argv[2];
if (!target || !process.env.DATABASE_URL)
  throw Error("Set DATABASE_URL and supply a new .dump filename.");
const conn = new URL(process.env.DATABASE_URL);
const password = conn.searchParams.get("password") || decodeURIComponent(conn.password);
conn.searchParams.delete("password");
conn.password = "";
const out = await open(target, "wx", 0o600);
try {
  await new Promise((ok, fail) => {
    const child = spawn("pg_dump", ["--format=custom", "--no-owner", "--dbname", conn.href], {
      stdio: ["ignore", out.fd, "inherit"],
      env: { ...process.env, PGPASSWORD: password || process.env.PGPASSWORD || "" },
    });
    child.once("error", fail);
    child.once("exit", (code) => (code === 0 ? ok() : fail(Error("pg_dump failed."))));
  });
  await out.close();
  console.log("Created a PostgreSQL backup at " + target);
} catch (e) {
  await out.close();
  await unlink(target);
  throw e;
}
