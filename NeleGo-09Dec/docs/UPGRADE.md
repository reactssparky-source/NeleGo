# Version 3 upgrade and verification

PostgreSQL is the application database for the catalog, stays, accounts, sessions, saved places, heritage observations, quotas, preferences and itineraries. SQLite is used only by the source-data importer and its migration tests.

PostGIS stores generated WGS84 geography points with GiST indexes for guides, landmarks, accommodation and imported points. Radius filtering uses metres, sorts by spheroidal distance and paginates using a stable tie-break. The map and natural-language radius queries call the same service. OSRM supplies driving geometry and time. The backend distinguishes disconnected routes, unavailable routing and entries sharing the same coordinate.

The upgrade fixes database concurrency issues in AI quota reservation, observation throttling and preference updates. Regression coverage includes duplicate bookmarks, owner isolation, account transfer, trip revisions, provider failures, import retries, rolled-back imports, coordinate updates and the inclusive 1 km boundary.

## Verified locally

- The production frontend compiled, and all 35 tests passed on PostgreSQL 17 with PostGIS 3.5.
- A prior 52-guide SQLite backup imported successfully. The second run detected the existing import.
- OSRM v6.0.0 processed a real Hampi OpenStreetMap extract. Route and Table returned 98.1 metres for the same pair of guide coordinates. The local extract also produced an unreachable pair.
- A disposable test loaded 100,000 synthetic map points. The query plan used the spatial index. On this machine, 320 local HTTP requests with 16 concurrent clients completed with zero errors, a median of 12.4 ms and a 95th percentile of 52 ms. The workload used warmed single-category radius reads.

## Before a mass launch

Build and periodically refresh the complete regional routing graph and POI data, verify sourced hotel coverage, connect approved commercial providers, and test availability with production credentials. Benchmark the expected traffic mix on the intended host, including map tiles, sign-ins, itinerary edits, Groq and OSRM. Exercise backups, recovery and monitoring. The standalone project includes a dated regional preview graph. Production credentials and prepared OSRM files are separate.
