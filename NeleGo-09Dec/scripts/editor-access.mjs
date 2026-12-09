import { createInterface } from "node:readline/promises";
import { spawnSync } from "node:child_process";
const rl = createInterface({ input: process.stdin, output: process.stdout });
try {
  console.log("NeleGo editor access\nStart NeleGo first. Register your own account in My journey.");
  console.log("Editors can read private reports and photos and publish visiting notes.");
  const email = (await rl.question("Registered email address: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) throw Error("Check the email address.");
  const mode = (await rl.question("Type GRANT or REVOKE for " + email + " to confirm: "))
    .trim()
    .toLowerCase();
  if (!["grant", "revoke"].includes(mode)) throw Error("Cancelled. Nothing changed.");
  const result = spawnSync(
    process.execPath,
    ["--env-file=.env", "scripts/editor.mjs", mode, email],
    { stdio: "inherit" },
  );
  process.exitCode = result.status ?? 1;
  if (result.status === 0) console.log("Reopen My journey on the website to see the change.");
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  rl.close();
}
