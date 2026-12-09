/** Start the API server. `npm start` also serves the built website. */
import { createApp } from "./app.mjs";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Node 24 reads optional local secrets without an extra dependency.
const envPath = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const port = Number(process.env.PORT || 3001);
const { app, database } = await createApp();
const server = app.listen(
  port,
  process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
  () => {
    console.log(`NeleGo backend: http://localhost:${port}`);
  },
);

function stop() {
  server.close(async () => {
    await database.close();
    process.exit(0);
  });
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("error", async (error) => {
  console.error(`Could not start the backend on port ${port}: ${error.message}`);
  await database.close();
  process.exit(1);
});
