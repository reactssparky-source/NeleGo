# NeleGo HTTP API

See [Heritage and directions](HERITAGE.md) for the cultural collection, private conservation reports, review queue and coordinate routing.

All routes use the same origin as the frontend. Send JSON and `Content-Type: application/json` for writes, including an empty object for logout or clearing chat. Cookies identify the current guest or signed-in account. Responses carrying personal data use `Cache-Control: no-store`.

| Method and path                        | Contract                                                                                                                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/data/osm-stays.json | Dated ODbL map extract only. No account or private provider data. |
| GET /api/health                        | PostGIS-backed readiness check                                                                                                                                                             |
| GET /api/destinations                  | Supports `q`, `district`, `category`, `region`, `popular`, `limit` (1–200), `offset`. Returns `destinations` and unpaginated `total`                                                      |
| GET /api/destinations/popular          | Editorial picks in ranked order. Supports the same filters                                                                                                                                |
| GET /api/destinations/:id              | Full guide, coordinates, references and review date                                                                                                                                       |
| GET /api/destinations/:id/nearby       | `radiusKm` up to 500. Sorted catalog matches with straight-line distances and the original guide’s stops                                                                                  |
| GET /api/districts?q=...               | District names, aliases, descriptions, references and counts                                                                                                                              |
| GET /api/districts/:id                 | District, attractions and popular picks. Historical names such as Ramanagara also resolve                                                                                                 |
| GET /api/stays                         | Search with destination ID/name or `lat` and `lng`. Aliases are /api/hotels and /api/accommodations                                                                                       |
| GET /api/accommodations/:id            | Directory property by permanent ID, for example `directory:mayura-badami`                                                                                                                 |
| GET /api/routes?from=hampi&to=badami   | Validated GeoJSON route in longitude/latitude order, road km and estimated driving minutes. Includes separate straight-line km                                                            |
| POST /api/auth/register                | JSON `{displayName,email,password}`. Password length 15–256. Creates a session and claims guest bookmarks                                                                                 |
| POST /api/auth/login, /api/auth/logout | Login takes email and password. Logout revokes the session. Both use HttpOnly cookies                                                                                                     |
| GET /api/auth/session                  | Returns a public user profile or null                                                                                                                                                     |
| GET, PATCH /api/auth/me                | Signed-in profile. Update `displayName` and/or `homeDistrict` (slug or null)                                                                                                              |
| GET, POST, DELETE /api/saved           | Read ids and destination details. Write `{destinationId}`. Duplicate saves are idempotent                                                                                                 |
| POST /api/observations                 | `{destinationId,kind,message,observedOn?,location?}`. Existing topics are preserved, message length 15–1500. Returns a receipt                                                                                  |
| GET, POST /api/chat                    | Read enabled providers, or submit `{message, destinationId?, previousTopic?, provider?, history?}`. Providers include guide, groq and openai. Up to 600 characters and 3 recent exchanges |
| GET, DELETE /api/chat/context          | Inspect or clear this owner’s preferences, recent places and saved trip. DELETE with `?scope=conversation` clears only discussion context                                                 |
| PATCH /api/chat/preferences            | Set travel interests, origin, preferred district, budget, group size, days, pace, travel style, transport and accommodation                                                               |
| POST /api/itineraries                  | Create or replace this owner’s current trip. Returns the validated itinerary with `revision`                                                                                              |
| GET, PATCH /api/itineraries/current    | Resume or edit the current trip. PATCH takes `{revision,operation}`. A stale revision returns 409                                                                                         |

### Catalog filters

The display categories are heritage, ghats and coast. The attraction types are historical, waterfall, beach, temple, fort, wildlife-sanctuary, hill-station, palace, garden and craft. Use the value `all` to omit a filter.

### Itinerary request

```json
{
  "originId": "mysuru",
  "districts": ["mysuru", "kodagu", "hassan", "chikkamagaluru"],
  "days": 7,
  "partySize": 3,
  "budgetINR": 24000,
  "startDate": "2027-02-04",
  "interests": ["historical", "hill-station"],
  "style": "family",
  "transport": "car",
  "accommodation": "homestay",
  "pace": "slow",
  "specialRequirements": "Ask each operator about step-free access.",
  "useAI": true
}
```

Inputs also accept a single `destinationId` or `district`, and up to 600 characters of `preferences`. Days range from 1 to 14, group size from 1 to 12. The planner allocates at least one day to each explicitly requested district. An incomplete request uses a two-day, one-traveller default. Open days remain in the result when the guide runs out of suitable stops.

Example edit: `{"revision":1,"operation":{"action":"replace","index":1,"types":["historical"]}}`. Indices start at zero. Other operations are `duration` with `days`, `origin` with `originId`, `add` with `types`, `cheaper` with an optional total `budget`, and `remove-adventure`.

The server validates [the itinerary JSON Schema](../backend/schema/itinerary.v1.json) and looks up stop IDs before saving. The response includes `schemaVersion`, title and trip overview, daily stops, morning/afternoon/evening activity suggestions, accommodation areas and route legs. Null road metrics mean an estimate was unavailable. Admission prices remain with the source operator. Budgets are arithmetic allocations of the traveller’s own total.

### Accommodation search

`GET /api/hotels?destinationId=coorg&kind=resort&radius=20&catalogOnly=true` works from the local operator directory. For partner offers, omit `catalogOnly` and supply `checkin`, `checkout`, `adults` and `rooms`. Searching by destination alone defaults to tomorrow for one night. Map-point searches require dates. Both support `minPrice`, `maxPrice` and the hotel, resort, homestay, rooms and pg types. Ratings keep the provider’s scale and review count. Only eligible fresh INR quotes can match a price filter.

### Operator editing

Grant the editor role from the host using `npm run editor -- grant registered@example.com`. The user then signs in normally. `revoke` withdraws that role. Ordinary accounts cannot grant it to themselves.

| Editor endpoint                           | Operation                                                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| POST /api/admin/destinations              | Create a sourced guide. Use the public destination JSON as the field template                                    |
| PUT, DELETE /api/admin/destinations/:id   | Update or remove a guide. Visitor references and the last remaining guide in a district protect against deletion |
| PATCH /api/admin/districts/:id            | Update the description and/or HTTPS source                                                                       |
| POST /api/admin/accommodations            | Add a sourced property with coordinates, facilities and operator/contact links                                   |
| PUT, DELETE /api/admin/accommodations/:id | Update or remove an operator directory entry. Commercial fields belong to the provider feed                      |

Status codes include 400 for input, 401 for missing authentication, 403 for an unauthorised write, 404 for an unknown record, 409 for conflicts, 413 for oversized JSON, 429 for throttling and 503 for an unavailable routing provider. A known pair with no connecting route returns `status: "no_route"` and null road metrics.

## Nearby search

GET /api/data/osm-places.json downloads the local ODbL search dataset separately from the stay directory. Each object has an OpenStreetMap type/ID, coordinates, category and a nullable name.

GET /api/nearby accepts origin (mapped ID or unambiguous name) or lat and lng. Set radiusKm from 0.001 to 500, kind to all, destination, landmark, stay or poi, and optionally provide category, q, limit and offset. Pass excludeCenter=true for a pin search to omit points within one metre of the origin. It returns origin, items, distanceType and hasMore. Example: /api/nearby?origin=hampi&category=temple&radiusKm=1. Driving directions accept from and to IDs, or fromLat and fromLng with a to ID.

## Map preview and services

- GET /api/routes?preview=1&from=hampi&to=badami uses the configured OSRM service with local fallback for missing or unavailable providers. To use arbitrary pins, replace each named endpoint with fromLat and fromLng, or toLat and toLng. Coordinates must be within the supported map extent. The regular route API without preview=1 retains its provider-only contract.
- A successful preview includes a GeoJSON LineString with longitude first, distanceKm, durationMinutes, snapMeters, source and liveTraffic. The local service may return same_access if two pins share an access point or no_route if there is no usable road. No estimated line is substituted. A busy worker returns 429.
- GET /api/routes/search?q=mysuru&lat=12.3&lng=76.6 searches guides, stops, stays and named map entries. Enter 2 to 90 characters. At most 20 matches are returned with type and proximity to the reference pin.
- GET /api/nearby?origin=mysuru-palace&category=medical&radiusKm=5 uses the PostGIS radius filter. Other examples include grocery, medicines, clinic, hospital, parking, drinking-water, toilets and transit.
- GET /api/routes/background?s=12.29&w=76.64&n=12.32&e=76.68&z=15 returns a simplified local backdrop for a viewport if the interactive tile layer fails.
- GET /api/data/karnataka-roads.ng.gz and GET /api/data/atlas-background.json.gz provide the reusable ODbL datasets. See ROUTES.md for provenance and rebuild steps.
