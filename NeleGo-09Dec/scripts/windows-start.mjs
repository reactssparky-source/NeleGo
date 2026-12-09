// This launcher uses only Node built-ins so it can run before dependencies are installed.
import { spawn, spawnSync } from "node:child_process";
import { configure, availablePort } from "./setup-local.mjs";
import * as fs from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../", import.meta.url));
const isWindows = process.platform === "win32";
const has = (dir, file) => fs.existsSync(join(dir, file));
const docker = isWindows ? "docker.exe" : "docker";

function run(cwd, bin, args, options = {}) {
  const result = spawnSync(bin, args, { cwd, stdio: "inherit", ...options });
  if (result.error || result.status !== 0)
    throw Error(
      "Could not finish " +
        basename(bin) +
        " " +
        args.slice(0, 2).join(" ") +
        ". Check the message above.",
    );
  return result;
}

async function startDocker(cwd) {
  const ready = () =>
    spawnSync(docker, ["info", "--format", "{{.ServerVersion}}"], {
      cwd,
      stdio: "ignore",
      timeout: 6000,
    }).status === 0;
  if (ready()) return;
  const app = ["ProgramFiles", "LOCALAPPDATA"]
    .map((key) => join(process.env[key] || homedir(), "Docker", "Docker", "Docker Desktop.exe"))
    .find((f) => fs.existsSync(f));
  if (isWindows && app) {
    console.log("Waiting for Docker Desktop to start...");
    const child = spawn(app, [], { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
    const until = Date.now() + 120000;
    while (Date.now() < until) {
      await sleep(2400);
      if (ready()) return;
    }
  }
  throw Error("Open Docker Desktop, wait for the engine to start, then run Start NeleGo again.");
}

async function launch(root) {
  const url = "http://127.0.0.1:" + process.env.PORT + "/";
  const dev = spawn(process.execPath, ["backend/server.mjs"], { cwd: root, stdio: "inherit" });
  const exit = new Promise((resolve) => {
    dev.once("exit", (code) => resolve(code));
    dev.once("error", () => resolve(1));
  });
  const until = Date.now() + 90000;
  let opened = false;
  while (Date.now() < until && dev.exitCode === null && !dev.signalCode) {
    await sleep(550);
    try {
      const api = await fetch(url + "api/health", { signal: AbortSignal.timeout(1200) });
      if (!(await (await fetch(url)).text()).includes("Heritage &amp; Routes")) continue;
      if (!api.ok || (await api.json()).status !== "ok") continue;
      console.log("\nNeleGo is ready at " + url + "  Keep this window open. Press Ctrl+C to stop.");
      if (isWindows) {
        const browser = spawn("explorer.exe", [url], { stdio: "ignore" });
        browser.on("error", () => console.log("Open " + url + " in your browser."));
        browser.unref();
      }
      opened = true;
      break;
    } catch {
      /* Vite and Express can start a few seconds apart. */
    }
  }
  if (!opened) console.error("The website did not become ready. Check the server messages above.");
  process.exitCode = (await exit) ?? 1;
}

async function main() {
  if (Number(process.versions.node.split(".")[0]) < 24)
    throw Error("Install Node.js 24 or newer first.");
  console.log("NeleGo standalone | " + source);
  for (const name of ["package.json", "compose.yaml", "frontend/index.html", "backend/server.mjs"])
    if (!has(source, name)) throw Error("Please extract the entire ZIP first.");
  // The settings are kept in this folder on all subsequent runs.
  const local = await configure(source);
  Object.assign(process.env, local, {
    PORT: String(await availablePort(5188)),
    HOST: "127.0.0.1",
    NODE_ENV: "development",
    COMPOSE_FILE: join(source, "compose.yaml"),
  });
  console.log("Starting Docker Desktop and the standalone PostgreSQL database...");
  await startDocker(source);
  run(source, docker, [
    "compose",
    "--project-name",
    local.COMPOSE_PROJECT_NAME,
    "--env-file",
    ".env",
    "-f",
    "compose.yaml",
    "up",
    "-d",
    "--wait",
    "db",
  ]);

  const packages = [
    "pg",
    "sharp",
    "@fontsource/noto-sans-kannada",
    "express",
    "vite",
    "react",
    "react-dom",
    "lucide-react",
    "ajv",
    "typescript",
    "@vitejs/plugin-react",
  ];
  if (!packages.every((name) => has(source, "node_modules/" + name + "/package.json"))) {
    console.log("Installing dependencies. First launch requires internet access.");
    if (isWindows)
      run(source, "cmd.exe", ["/d", "/c", "npm.cmd ci --include=dev --no-fund --no-audit"]);
    else run(source, "npm", ["ci", "--include=dev", "--no-fund", "--no-audit"]);
  }
  console.log("Preparing the Karnataka guides and stays...");
  run(source, process.execPath, ["scripts/migrate.mjs"]);
  if (!has(source, "dist/index.html")) run(source,process.execPath,["node_modules/vite/bin/vite.js","build"]);
  await launch(source);
}
if (resolve(process.argv[1] || "") === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error("\n" + error.message);
    process.exitCode = 1;
  });
