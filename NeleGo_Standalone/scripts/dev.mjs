/** Cross-platform launcher: one command starts Express and Vite. */
import { availablePort } from "./setup-local.mjs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
process.env.PORT ||= String(await availablePort(3002));
process.env.NELEGO_WEB_PORT ||= String(await availablePort(5174));
const forwardedArguments = process.argv.slice(2);
const children = [
  spawn(process.execPath, ["--watch", "backend/server.mjs"], { cwd: root, stdio: "inherit" }),
  spawn(process.execPath, ["node_modules/vite/bin/vite.js", ...forwardedArguments], {
    cwd: root,
    stdio: "inherit",
  }),
];
let stopping = false;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = exitCode;
}

for (const child of children) {
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping) stop(code ?? 1);
  });
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
