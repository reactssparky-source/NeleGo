CREATE TABLE osm_places (
 id text PRIMARY KEY, name text NOT NULL, alias text NOT NULL, category text NOT NULL,
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 source text NOT NULL, imported_at timestamptz NOT NULL DEFAULT now(),
 location geography(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude,latitude),4326)::geography) STORED
);
CREATE INDEX osm_places_location_gist ON osm_places USING gist(location);
CREATE INDEX osm_places_alias ON osm_places(alias);
CREATE INDEX osm_places_category ON osm_places(category);
