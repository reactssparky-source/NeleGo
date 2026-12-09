# NeleGo road previews

## Everyday use

Select Map → Directions. Use a name, the two map-pin buttons or drag a marker. Clear both fields to tap A and then B. To use your device position, choose Use my location. That location is sent to the NeleGo server for routing and proximity searches. When you open Google Maps, both selected points are sent to Google. A configured external OSRM host also receives the two coordinates. Use a trusted provider. Precise locations are not stored in a user profile by the planner. Avoid recording private query strings in access logs.

The dark green A is the start. The terracotta B is the destination. A white edge keeps the blue road visible on bright or dark streets. Small blue dots show where the vehicle route starts and ends. An off-road gap of 50 metres or more appears beside the estimate. It is a direct gap, with no assumed walking path. Check the correct gate or trail with the site.

## How a route is made

1. The UI sends the two chosen coordinate pairs to GET /api/routes with preview=1. The configured OSRM service takes priority. A disconnected route is respected. A missing, busy or failed provider or a remote snap outside the supported range triggers a local preview.
2. One worker per Node process loads the compressed regional road network on demand. A grid locates each pin on the nearest connected segment. A bidirectional Dijkstra search applies direction flags, partial first and last segments, speed estimates and road length. Coordinates are returned as GeoJSON. No road is drawn if a pin is more than 7.4 km from the graph. If two pins share an access point the interface explains that.
3. The preview uses mapped roads in the Karnataka extract dated 3 December 2026. There are 3,422,056 graph vertices and 3,742,800 road segments. The local calculation lacks turn relations, dynamic access, full gate and barrier information, traffic signals, temporary roadworks, weather, live traffic and border shortcuts outside the extract. Driving times can be optimistic. Check current directions in Google Maps. The route can differ from the Google Maps route.
4. The local server caches up to 64 completed previews and coalesces duplicate work. The worker limits simultaneous requests and shuts down after five idle minutes. Allow roughly 600 MB of headroom for the local map worker in addition to the database, application and browser. For multiple production replicas use a maintained OSRM deployment and a tile service suitable for the expected traffic.
5. Interactive OpenStreetMap raster tiles are requested normally. When tiles fail the site can draw simplified local roads, water, green areas and locality labels from the packaged data. Local maps omit many features. This does not turn NeleGo into a fully offline phone navigation application.

## Nearby results

PostGIS filters the requested radius by geographic distance. A service may be farther by road. The automatic catalogue update merges by OSM ID and preserves previously imported rows. The snapshot adds 25,881 service records and 24,207 localities to 21,127 previous records. Listings, names and positions can be incomplete or out of date. A map record does not certify medical capacity, emergency availability, drinking water quality or opening hours.

## Rebuilding the data

Visitors need no additional tools. Maintainers can rebuild from a regional OSM PBF in a temporary working folder using Python 3 with osmium, gzip and a C++17 compiler on a little-endian Linux machine. Set PROJECT to the absolute project folder and put the input at karnataka.osm.pbf. Review the source date, the ODbL notice and the catalogue release ID before distributing a newer snapshot.

```sh
python3 "$PROJECT/scripts/map-data/extract.py"
python3 "$PROJECT/scripts/map-data/towns.py"
python3 "$PROJECT/scripts/map-data/backdrop.py"
python3 "$PROJECT/scripts/map-data/merge.py"
g++ -O3 -std=c++17 "$PROJECT/scripts/map-data/compile.cpp" -o build-roads
./build-roads < atlas-ways.raw > network.bin
gzip -n -6 -c network.bin > "$PROJECT/backend/data/karnataka-roads.ng.gz"
cp atlas-background.json.gz "$PROJECT/backend/data/"
```

The merge script appends previously unseen source IDs. Review removals and corrections separately. The compiler keeps shared junctions, simplifies bends by about 2.2 m and selects the main strongly connected component. Its NG02 file contains unsigned vertex and edge counts followed by signed coordinate deltas in millionths of a degree, per-vertex edge counts, signed destination index deltas and a speed byte with a high one-way bit. Integers other than the speed byte use base-128 varints with zigzag encoding for signed values.

See THIRD_PARTY_NOTICES.md for the source, licence and public dataset downloads.
