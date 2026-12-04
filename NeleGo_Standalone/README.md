# NeleGo standalone

## Open the website on Windows

1. Extract the entire ZIP into a new folder. Keep all files together.
2. Open **NeleGo_Standalone** and double-click **Start NeleGo.cmd**. Windows may hide the .cmd extension.
3. Leave that window open. The launcher opens your browser when the site is ready. If necessary, open the local address printed in the window, usually http://127.0.0.1:5174/.

You need Node.js 24 or newer with npm, Docker Desktop using Linux containers and an internet connection on first launch. The first run may take several minutes to download packages and the PostGIS image. You do not need an existing project, an old database, a VS Code terminal or an API key to explore the guide.

Press **Ctrl+C** to stop the website. To reopen it later, double-click the same launcher in the same folder. The local database remains available to that copy. To pause its container, open a terminal here and run `docker compose stop db`.

## What is separate

The first run creates a unique Docker Compose project, a PostgreSQL volume and local settings in this folder. Guides, photos and listings are included. Personal accounts, saved places, reports and AI keys start fresh. The website and API try ports 5174 and 3002 first, then choose available ports. The standalone edition uses distinct browser cookies.

Keep the generated .env file private and in place. It identifies this installation and its database. To share a fresh copy with a teammate, send the original ZIP. Avoid extracting the ZIP over a folder you already use.

The Groq integration is optional. To enable it, put your own key in the generated .env file under GROQ_API_KEY and restart. Google Maps directions are available without a local routing server. For OSRM driving estimates see [Production and routing](docs/PRODUCTION.md).

## Open the code in VS Code

Open **NeleGo.code-workspace** in the extracted folder. For manual startup from a new terminal in this folder run the following.

```powershell
npm.cmd ci
npm.cmd run setup:local
docker compose up -d --wait db
npm.cmd run dev
```

## About the project

The VS Code edition of the Karnataka tourism guide uses React, TypeScript, Express, PostgreSQL, PostGIS and OSRM. Its catalog includes 66 guides across 31 districts, 63 distinct map stops, 138 linked points of interest and 1,907 stay records. Three broad area guides remain available in search and saved trips. The district map uses specific attractions in their place.

See [Heritage, culture and directions](docs/HERITAGE.md) for a walkthrough, reporting permissions and the editor review queue.

## Try the map and AI

Under **Where to?**, choose a district. Select a numbered pin or picture to see the site, visiting tips and up to three stays. **Full guide** opens the existing history, local culture, food and saved places interface. **Nearby stays** opens the full list. Select a preview listing to open that property. The list and its pins grow together as you choose **Show more nearby stays**.

For example, try **Vijayanagara → Vijaya Vittala Temple** and then **Bagalkote → Durga Temple, Aihole**. If fewer than three listings fall inside the selected radius, the card shows how far it widened the search, up to 50 km. Distances are straight-line measurements. A river, route diversion or access restriction can make a road journey much longer.

In **Around this place**, choose Hampi, Temples and a 1 km radius. You can also click a point on the map. The results list and map use the same PostGIS query. Ask NeleGo AI “Which temples are within a kilometre of Hampi?” to run it from chat. A place missing from the local catalog or regional import can yield an empty list.

**Driving routes** between sites and stays use OSRM. Visitors can also open both pins in Google Maps. Set ROUTING_BASE_URL to your existing OSRM endpoint or prepare your own road graph using [Production and routing](docs/PRODUCTION.md). Radius search works as soon as PostgreSQL is running.

## Commands

| Command | Purpose |
|---|---|
| npm run build | Type-check React and build the production frontend |
| npm start | Serve the built site and API |
| npm test | Run the suite using an isolated schema in TEST_DATABASE_URL |
| npm run db:migrate | Apply PostgreSQL migrations and seed the catalog |
| npm run backup -- nelego.dump | Create a new pg_dump archive using installed PostgreSQL client tools |
| npm run editor -- grant user@example.com | Grant catalog editing access to an existing account |
| npm run poi:import -- karnataka.geojsonseq | Import named regional OpenStreetMap points |
| npm run osrm:prepare -- region.osm.pbf | Build a versioned OSRM driving graph |
| node --env-file=.env scripts/benchmark-nearby.mjs | Benchmark nearby queries in a disposable test schema |

See [API](docs/API.md), [upgrade and verification](docs/UPGRADE.md), [stay providers](docs/STAYS_API.md) and [NeleGo AI](docs/TRAVEL_CHAT.md).
