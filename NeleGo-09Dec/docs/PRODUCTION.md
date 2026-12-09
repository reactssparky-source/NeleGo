# Hosting and statewide driving routes

Use PostgreSQL 17 with PostGIS and pg_trgm, persistent storage, encrypted private connections and automated backups. Point every web replica at the same DATABASE_URL. Run npm ci and npm run build before deployment. Set NODE_ENV=production, PUBLIC_ORIGIN to the HTTPS public URL, and TRUST_PROXY only for known proxy addresses. Keep Groq and booking-provider secrets on the server.

Run npm run db:migrate as a migration role permitted to install extensions and create tables. A database administrator can install PostGIS and pg_trgm beforehand. For serving traffic set DB_AUTO_MIGRATE=false and supply a runtime role with schema USAGE, table SELECT/INSERT/UPDATE/DELETE and sequence USAGE. Set default privileges for future tables and sequences. Grant the migration role separately. The included Compose stack is for local development.

Size PG_POOL_MAX against the database connection limit across all replicas. The default is 10 per process. API_MAX_INFLIGHT defaults to 160 per replica and returns a retryable 503 when saturated. Configure ingress rate limits, alerts for slow queries, pool waits and provider errors, and retention jobs for expired sessions and guest data. Test restore and failover on staging. Use pg_restore into an empty database with the extensions available when restoring custom-format backups.

## Prepare OSRM

Download a current OpenStreetMap extract covering Karnataka and the intended approach roads, such as Geofabrik's [Southern Zone](https://download.geofabrik.de/asia/india/southern-zone.html). Check the publisher's checksum and available disk and memory before processing. The graph build stores a local copy of the input plus generated files.

```powershell
npm.cmd run osrm:prepare -- "C:\maps\southern-zone-latest.osm.pbf"
docker compose --profile routing up -d --force-recreate osrm
```

The preparation command runs extract, partition and customize with the official OSRM v6.0.0 car profile. A successful build switches routing-data/CURRENT to the new snapshot. Keep the previous snapshot for rollback. For local Compose, the standalone launcher assigns the routing port in .env. Check OSRM_PORT and ROUTING_BASE_URL there. In production keep OSRM on the private network and use its internal URL. Road distance and driving time depend on the graph and snapping. Disconnected locations can legitimately have no driving route. Times exclude live traffic.

## Increase nearby-search coverage

Use a regional OpenStreetMap extract and Osmium to export named point features as GeoJSON sequences. One example for visitor facilities follows.

```sh
osmium tags-filter region.osm.pbf n/amenity n/tourism n/historic n/natural n/leisure -o points.osm.pbf
osmium export points.osm.pbf -f geojsonseq -a type,id -o points.geojsonseq
npm run poi:import -- points.geojsonseq
```

The importer processes named nodes with recognized tags in batches, tracks their OSM IDs and source links, and updates existing rows by ID. It uses a transaction so a malformed import rolls back. Use an extract covering the desired region. Closed or removed features need reconciliation when refreshing snapshots. Attribute OpenStreetMap contributors and follow the [Open Database License](https://www.openstreetmap.org/copyright).

Map display tiles, routing data and the POI directory have independent update schedules. For heavy public traffic provision a tile service sized for the audience.
