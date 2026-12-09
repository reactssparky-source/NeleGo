/** Build the Express app. Keeping this separate from listen() makes testing simple. */
import { catalogAdminRoutes } from "./routes/catalog-admin.mjs";
import express from "express";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openDatabase } from "./database.mjs";
import { authRoutes } from "./routes/auth.mjs";
import { sessionIdentity } from "./middleware/visitor.mjs";
import { navigationRoutes } from "./routes/navigation.mjs";
import { itineraryRoutes } from "./routes/itineraries.mjs";
import { createRouting } from "./services/routing.mjs";
import { destinationRoutes, districtRoutes } from "./routes/destinations.mjs";
import { savedPlaceRoutes } from "./routes/saved-places.mjs";
import { observationRoutes } from "./routes/observations.mjs";
import { stayRoutes } from "./routes/stays.mjs";
import { chatRoutes } from "./routes/chat.mjs";

const builtFrontend = fileURLToPath(new URL("../dist/", import.meta.url));

import { nearbyRoutes } from "./routes/nearby.mjs";
export async function createApp({
  database: existingDatabase,
  databaseOptions = {},
  staysOptions,
  chatOptions,
  routeOptions,
  env = process.env,
} = {}) {
  const production = env.NODE_ENV === "production";
  const origin = env.PUBLIC_ORIGIN ? new URL(env.PUBLIC_ORIGIN) : null;
  if (production && (!origin || origin.protocol !== "https:"))
    throw Error("Set PUBLIC_ORIGIN to the public HTTPS origin in production.");
  const road = createRouting({ env, ...routeOptions });
  const maxInflight = Number(env.API_MAX_INFLIGHT || 160);
  if (!Number.isInteger(maxInflight) || maxInflight < 1 || maxInflight > 10000)
    throw Error("API_MAX_INFLIGHT must be 1–10000.");
  const database =
    existingDatabase || (await openDatabase({ url: env.DATABASE_URL, ...databaseOptions }));
  const app = express();
  app.locals.production = production;
  app.locals.publicOrigin = origin?.origin;
  if (env.TRUST_PROXY)
    app.set(
      "trust proxy",
      env.TRUST_PROXY.split(",").map((v) => v.trim()),
    );
  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "SAMEORIGIN",
    });
    if (production) res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });
  app.disable("x-powered-by");
  app.post("/api/observations", express.json({ limit: "3mb" }));
  app.use(express.json({ limit: "16kb" }));

  app.use("/api", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  let inflight = 0;
  app.use("/api", (_req, res, next) => {
    if (inflight >= maxInflight)
      return res
        .set("Retry-After", "1")
        .status(503)
        .json({ error: "The travel desk is busy. Please retry shortly." });
    inflight++;
    let done = false;
    const release = () => {
      if (!done) {
        done = true;
        inflight--;
      }
    };
    res.once("finish", release);
    res.once("close", release);
    next();
  });
  app.use("/api", sessionIdentity(database));
  app.use("/api/admin", catalogAdminRoutes(database));
  app.use("/api/auth", authRoutes(database));
  // Offer the derivative map dataset independently of private and operator data.
  app.get("/api/data/osm-stays.json", (_req, res) =>
    res.download(
      fileURLToPath(new URL("./data/osm-stays.json", import.meta.url)),
      "osm-stays.json",
    ),
  );
  app.get("/api/data/osm-places.json", (_req, res) =>
    res.download(
      fileURLToPath(new URL("./data/osm-places.json", import.meta.url)),
      "osm-places.json",
    ),
  );
  for (const file of ["karnataka-roads.ng.gz", "atlas-background.json.gz"]) {
    app.get("/api/data/" + file, (_req, res) =>
      res.download(fileURLToPath(new URL("./data/" + file, import.meta.url)), file),
    );
  }
  app.get("/api/heritage", async (req, res) => {
    const { q = "", category = "" } = req.query;
    if (
      typeof q !== "string" ||
      typeof category !== "string" ||
      q.length > 100 ||
      category.length > 80
    )
      return res.status(400).json({ error: "Use a shorter search or category." });
    const rows = await database.all(
      "SELECT data FROM living_heritage WHERE ($1='' OR lower(category)=lower($1)) AND strpos(lower(title||' '||region||' '||category||' '||(data->>'story')),lower($2))>0 ORDER BY position LIMIT 100",
      category.trim(),
      q.trim(),
    );
    res.json({ entries: rows.map((r) => r.data) });
  });
  app.use("/api/districts", districtRoutes(database));
  app.use("/api/routes", navigationRoutes(database, road));
  app.use("/api/itineraries", itineraryRoutes(database, { env, ...chatOptions }, road));
  app.get("/api/health", async (_request, response) =>
    response.json({
      status: (await database.one("SELECT postgis_version() AS live")).live ? "ok" : "unavailable",
    }),
  );
  app.use("/api/nearby", nearbyRoutes(database));
  app.use("/api/destinations", destinationRoutes(database));
  app.use("/api/saved", savedPlaceRoutes(database));
  app.use("/api/observations", observationRoutes(database));
  app.use(
    ["/api/stays", "/api/accommodations", "/api/hotels"],
    stayRoutes(database, { env, ...staysOptions }),
  );
  app.use(
    "/api/chat",
    chatRoutes(database, { env, ...chatOptions }, road, { env, ...staysOptions }),
  );
  app.use("/api", (_request, response) =>
    response.status(404).json({ error: "That API route does not exist." }),
  );

  // After `npm run build`, one server serves both the frontend and API.
  // During `npm run dev`, Vite serves the frontend instead.
  if (existsSync(builtFrontend)) {
    app.use(express.static(builtFrontend));
    app.get(/.*/, (request, response) => {
      if (request.path === "/" || request.path === "/credits") {
        return response.sendFile("index.html", { root: builtFrontend });
      }
      response.status(404).send("Page not found.");
    });
  }

  // Express uses four arguments to recognise an error-handling middleware.
  app.use((error, _request, response, _next) => {
    if (error.type === "entity.parse.failed") {
      return response.status(400).json({ error: "Please send valid JSON." });
    }
    if (error.type === "entity.too.large") {
      return response.status(413).json({ error: "That submission is too large." });
    }
    console.error("NeleGo request failed:", error.message);
    response.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return { app, database };
}
