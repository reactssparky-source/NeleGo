import { stat, mkdir, writeFile, rename, copyFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
const input = process.argv[2];
if (!input || !input.endsWith(".osm.pbf"))
  throw Error(
    "Pass a regional .osm.pbf file. See docs/PRODUCTION.md for the Southern Zone download.",
  );
const file = resolve(input);
if (!(await stat(file)).isFile()) throw Error("Choose a local .osm.pbf file.");
const root = fileURLToPath(new URL("../routing-data/", import.meta.url)),
  snapshot = "roads-" + randomUUID(),
  stage = join(root, snapshot);
await mkdir(stage, { recursive: true });
await copyFile(file, join(stage, "karnataka.osm.pbf"));
const image = "ghcr.io/project-osrm/osrm-backend:v6.0.0";
function run(args) {
  return new Promise((ok, fail) => {
    const child = spawn("docker", ["run", "--rm", "-v", stage + ":/data", image, ...args], {
      stdio: "inherit",
    });
    child.once("error", fail);
    child.once("exit", (code) =>
      code === 0 ? ok() : fail(Error(args[0] + " failed. Inspect the output above.")),
    );
  });
}
console.log("Preparing " + snapshot);
await run(["osrm-extract", "-p", "/opt/car.lua", "/data/karnataka.osm.pbf"]);
await run(["osrm-partition", "/data/karnataka.osrm"]);
await run(["osrm-customize", "/data/karnataka.osrm"]);
await stat(join(stage, "karnataka.osrm.cell_metrics"));
const next = join(root, "CURRENT-" + snapshot);
await writeFile(next, snapshot + "\n");
await rename(next, join(root, "CURRENT"));
console.log("Road graph ready. Run docker compose --profile routing up -d --force-recreate osrm.");
