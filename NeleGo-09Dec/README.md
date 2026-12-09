# NeleGo standalone

This edition serves the included build. After editing frontend code run `npm.cmd run build` and restart, or use `npm.cmd run dev` for development.

## Open the website on Windows

1. Extract the entire ZIP into a new folder. Keep all files together.
2. Open **NeleGo_Standalone** and double-click **Start NeleGo.cmd**. Windows may hide the .cmd extension.
3. Leave that window open. The launcher opens your browser when the site is ready. If necessary, open the local address printed in the window, usually http://127.0.0.1:5188/.

You need Node.js 24 or newer with npm, Docker Desktop using Linux containers and an internet connection on first launch. The first run may take several minutes to download packages and the PostGIS image. You do not need an existing project, an old database, a VS Code terminal or an API key to explore the guide.

Press **Ctrl+C** to stop the website. To reopen it later, double-click the same launcher in the same folder. The local database remains available to that copy. To pause its container, open a terminal here and run `docker compose stop db`.

## Find a route or a nearby service

1. Open **Map → Directions**. Search **Mysuru Palace** for A and **Chamundi Hill** for B. The blue line follows mapped roads. The numbers estimate driving time and road distance. Drag a marker to adjust it or press the swap button to reverse the journey.
2. To choose both points yourself, press **Clear**, then tap the map twice. You can also select the small pin beside either input or choose **Use my location** for A. Location is requested only when you choose that option.
3. Choose **Open directions in Google Maps** for turn-by-turn guidance. If a marker lies away from a road, check the entrance or path separately. The displayed gap is a direct measurement and is excluded from the driving estimate.
4. Below the map choose A or B under **Find nearby services**. In **Around this place**, try **Groceries**, **Clinics & hospitals**, **Pharmacies**, **Parking**, **Drinking water** or **Public transport**. Set a radius and use **Show route** beside a result. **Explore map** returns to the district and numbered pins.
5. Open a monument or select a stay to plan a journey directly. The list of services comes from map records dated 3 December 2026. Check opening hours, access and facilities with the provider.

The map preview works without an API key. OSRM is used when available. A bundled OpenStreetMap road network supplies local driving previews when the server is absent or unavailable. The first local preview takes longer while the roads load. The local engine estimates speed by road class, honours mapped one-way streets and excludes many restricted roads. It has no live traffic, temporary closures, complete turn restrictions or guaranteed entrance information. For disconnected pins, Google Maps remains available. See [Road data and limits](docs/ROUTES.md).

## Try the new features

- Choose **ಕನ್ನಡ** at the top to use Kannada, or **English** to switch back. Try searching for **ಬೀದರ್ ಕೋಟೆ**. The browser remembers the language.
- Open **History & photos**. Pick a time period or choose **Then & now**. Compare two pictures, then choose **Try the slider** and drag or use the arrow keys.
- Open **Conservation → Report a concern**. Select the place, describe the issue and optionally choose a photo. Preview, replace or remove it before sending. Open **My reports** for the reply.
- For a lasting report history, sign in through **My journey** before reporting. On a phone, tap the bookmark to open My journey. Guests need their original visitor cookie. Signing in, signing out or clearing cookies changes guest access.

## Open the admin dashboard

1. Start the website. In **My journey**, open the sign-in section and choose **Create a new account**. Use your own account.
2. Keep the website running. In the extracted folder double-click **Editor Access.cmd**. Enter that registered email address, check it and type **GRANT**. Only grant trusted reviewers access to private photos.
3. Close and reopen **My journey** and choose **Admin dashboard**. Use **Reports** to review photos, change status and reply to the reporter. Use **Guides** to check a source and publish a visiting note. A public note must never contain private report details.
4. To remove access use the same file, email address and **REVOKE**. Permissions are local to this installation. Anyone with access to the host’s project files and database settings should be treated as an administrator.

## What is separate

The first run creates a unique Docker Compose project, a PostgreSQL volume and local settings in this folder. Guides, photos and listings are included. Personal accounts, saved places, reports and AI keys start fresh. The website and API try ports 5188 on one server first, then choose available ports. The standalone edition uses distinct browser cookies.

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

Type **Bid** into **Where does your heart go?**. Use the right arrow to complete a name, or the up and down keys and Enter to choose a district or guide. Try **Bidra** to check spelling suggestions.

In **Around this place**, try **Bidar Fort → Restaurants and fast food → 5 km**. Change the radius or category to refresh results. Match numbered pins to the list, or select **Show route** beside a result. Only places inside the chosen radius appear in the list. When a category is empty, the closest known match up to 500 km away may appear separately with a button to widen the search. Map records may be incomplete. The supplied OpenStreetMap snapshot has 71,215 additional points, areas and localities, loaded automatically into the local database.

**Directions** previews the journey inside NeleGo. Turn-by-turn navigation opens in Google Maps. See [Production and routing](docs/PRODUCTION.md) for the optional OSRM service.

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
