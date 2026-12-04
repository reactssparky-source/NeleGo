# A guided tour of the code

## The five things to recognise

| Term      | Meaning in this project                                                       |
| --------- | ----------------------------------------------------------------------------- |
| Component | A reusable part of the screen, written as a React function                    |
| State     | Values React remembers, such as the search text or selected place             |
| Hook      | A function that groups React state and behaviour; ours is `useNeleGo`         |
| API route | A backend URL the frontend calls to read or save data                         |
| PostgreSQL    | The database service that keeps bookmarks and observations after a restart |

`.tsx` files contain TypeScript and React markup. `.ts` files contain TypeScript without markup. `.mjs` files are JavaScript modules run directly by Node.js. `.css` files control appearance. `.json` stores structured content.

## Read these files in this order

1. **`frontend/index.html`** — the browser's document, fonts, favicon and React entry point.
2. **`frontend/src/main.tsx`** — fetches the destination catalog, then renders the homepage or credits page.
3. **`frontend/src/App.tsx`** — assembles the header, seven page sections, footer and dialogs. This file is deliberately short.
4. **`frontend/src/sections/HeroSection.tsx`** — a familiar example: headings, search fields, a submit button and the decorative arrow.
5. **`frontend/src/hooks/useNeleGo.ts`** — the state and event handlers shared by the sections. For example, `search()` fetches filtered destinations and `toggleSave()` sends a bookmark change.
6. **`backend/app.mjs`** — assembles the API routes and, after a build, serves the website.
7. **`backend/routes/saved-places.mjs`** — a small example of reading and writing parameterised SQL.
8. **`backend/database.mjs` and `backend/schema.sql`** — create/open the PostgreSQL database and its tables.

The `model` prop is the object returned by `useNeleGo`: it groups shared state and event handlers. Each section selects the values and actions it needs from that object.

## Follow a search

1. You type “coffee” in `HeroSection` and submit its form.
2. The shared `search()` handler requests `/api/destinations?q=coffee`.
3. Express sends the request to `backend/routes/destinations.mjs`.
4. `backend/data/catalog.mjs` executes a parameterised PostgreSQL query against the catalog and its type index.
5. The API returns JSON; React updates `places`; `ExploreSection` renders the matching cards.

## Follow a bookmark

The bookmark button calls `toggleSave(id)`. That handler sends `POST /api/saved` to save, or `DELETE /api/saved` to remove. The backend resolves a session or guest cookie and changes only that owner’s rows. Its combined database key prevents duplicate bookmarks. The response updates the button and the journey count.

## Common edits

| I want to change…                                        | Open…                                                                                                |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Tagline, hero copy or arrow shape                        | `sections/HeroSection.tsx`                                                                           |
| Arrow spacing, hero photograph treatment or search panel | `styles/hero.css`                                                                                    |
| Forest/ivory colours and shared buttons                  | `styles/base.css`                                                                                    |
| Header or mobile menu                                    | `components/Header.tsx` and `styles/header.css`                                                      |
| The card layout                                          | `sections/ExploreSection.tsx` and `styles/explore.css`                                               |
| A place's history, coordinates, food or nearby stops     | `backend/data/ (original and expanded seed files), or the protected editor routes after first start` |
| Culture-story text                                       | `data/stories.ts`                                                                                    |
| Map pins, map bounds or nearby-stop behaviour            | `components/KarnatakaMap.tsx`                                                                        |
| Destination-dialog tabs                                  | `dialogs/DestinationDialog.tsx` and `styles/dialogs.css`                                             |
| The observation topics or validation                     | `backend/routes/observations.mjs`; update the form's topic list to match                             |
| Database tables                                          | `backend/schema.sql`                                                                                 |

Paths beginning with `sections/`, `styles/`, `components/`, `dialogs/` and `data/` in this table are relative to `frontend/src/` unless the full `backend/` path is shown.

## The hero arrow

The note and SVG arrow live inside `.search-action`, beside the actual search button. Their container is positioned relative to that button, rather than the entire screen. In `styles/hero.css`, `gap` controls the separation between the text and arrow; `bottom` controls the clearance above the white panel. The SVG `path` controls the curve and arrowhead. The callout stays hidden on narrow phones, as in the published design.

## Keep these distinctions clear

- Destination content lives in JSON. Saved places and submitted observations live in PostgreSQL.
- React handles what visitors see. Express validates and saves what visitors submit.
- `styles/index.css` only imports the named stylesheets. Each stylesheet keeps its own responsive rules below its base styles.
- `components/Modal.tsx` provides the shared dialog shell. The `dialogs/` files provide each dialog's content.
- The Leaflet files in `frontend/public/vendor/` are third-party library code. Edit `KarnatakaMap.tsx` and `styles/map.css` to change NeleGo's map.
- Changing `CREATE TABLE IF NOT EXISTS` does not migrate an existing table. If you later change the database schema, write a migration or start with a new development database after backing up any data you want to keep.

The official documentation is a useful next step: [React](https://react.dev/learn), [Express](https://expressjs.com/en/5x/api.html), [node-postgres](https://node-postgres.com/) and [Vite](https://vite.dev/guide/).

## Winter and accommodation updates

See [STAYS_API.md](STAYS_API.md) for the complete file map. Start with `frontend/src/components/MapJourney.tsx` for map/stays state, `WinterTouch.tsx` for seasonal controls, and `backend/services/stays/service.mjs` for data retrieval and matching. Provider adapters live in their own `providers/` directory.

For the expanded backend, see [the API reference](API.md) and [the NeleGo AI design](TRAVEL_CHAT.md).
