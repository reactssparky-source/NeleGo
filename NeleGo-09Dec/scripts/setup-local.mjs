// First run creates a private, independent Compose project in this folder only.
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

export async function availablePort(first) {
  for (let port = first; port < first + 50; port++) {
    const available = await new Promise((yes, no) => {
      const server = createServer();
      server.once("error", (e) => (["EADDRINUSE", "EACCES"].includes(e.code) ? yes(false) : no(e)));
      server.listen(port, "127.0.0.1", () => server.close(() => yes(true)));
    });
    if (available) return port;
  }
  throw Error("No local port available near " + first + ". Close unused servers and try again.");
}

export function validateSettings(text) {
  const env = parseEnv(text);
  const port = Number(env.POSTGRES_PORT);
  if (
    !/^nelego_fresh_[a-f0-9]{16}$/.test(env.COMPOSE_PROJECT_NAME || "") ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    !env.POSTGRES_PASSWORD ||
    env.DATABASE_URL !==
      "postgresql://nelego:" +
        encodeURIComponent(env.POSTGRES_PASSWORD) +
        "@127.0.0.1:" +
        port +
        "/nelego" ||
    env.TEST_DATABASE_URL !== env.DATABASE_URL + "_test"
  ) {
    throw Error(
      "This folder contains different database settings. Extract the standalone ZIP into a new empty folder. Keep the other folder intact.",
    );
  }
  return env;
}

export async function configure(root) {
  const file = join(root, ".env");
  try {
    return validateSettings(await readFile(file, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const port = await availablePort(55432);
  const routing = await availablePort(55000);
  const project = "nelego_fresh_" + randomBytes(8).toString("hex");
  const pass = randomBytes(24).toString("hex");
  const url = "postgresql://nelego:" + pass + "@127.0.0.1:" + port + "/nelego";
  const settings = [
    "# Private to this copy. Keep this file so the same database opens next time.",
    "COMPOSE_PROJECT_NAME=" + project,
    "POSTGRES_PORT=" + port,
    "POSTGRES_PASSWORD=" + pass,
    "DATABASE_URL=" + url,
    "TEST_DATABASE_URL=" + url + "_test",
    "OSRM_PORT=" + routing,
    "ROUTING_BASE_URL=http://127.0.0.1:" + routing,
    "# Optional. Add a Groq key here for live AI replies.",
    "GROQ_API_KEY=",
    "",
  ].join("\n");
  await writeFile(file, settings, { flag: "wx", mode: 0o600 });
  console.log("Created independent settings for this copy of NeleGo.");
  return validateSettings(settings);
}
if (resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  await configure(fileURLToPath(new URL("../", import.meta.url)));
  console.log("Local settings are ready. Start the database with docker compose up -d --wait db.");
}
