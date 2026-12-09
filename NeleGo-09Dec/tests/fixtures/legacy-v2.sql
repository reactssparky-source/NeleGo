CREATE TABLE IF NOT EXISTS districts (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT NOT NULL,
  aliases TEXT NOT NULL CHECK(json_valid(aliases)), source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS destinations (
  id TEXT PRIMARY KEY, district_id TEXT NOT NULL REFERENCES districts(id),
  name TEXT NOT NULL, region TEXT NOT NULL, category TEXT NOT NULL,
  rank INTEGER NOT NULL CHECK(rank >= 0), position INTEGER NOT NULL, search_text TEXT NOT NULL,
  guide TEXT NOT NULL CHECK(json_valid(guide))
);
CREATE INDEX IF NOT EXISTS destinations_by_district ON destinations(district_id,position);
CREATE INDEX IF NOT EXISTS destinations_by_rank ON destinations(rank,position);
CREATE TABLE IF NOT EXISTS destination_types (
  destination_id TEXT NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  type TEXT NOT NULL, PRIMARY KEY(destination_id,type)
);
CREATE INDEX IF NOT EXISTS types_by_name ON destination_types(type,destination_id);
CREATE TABLE IF NOT EXISTS accommodations (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, latitude REAL NOT NULL,
  longitude REAL NOT NULL, data TEXT NOT NULL CHECK(json_valid(data))
);
CREATE INDEX IF NOT EXISTS accommodation_location ON accommodations(latitude,longitude);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL, home_district TEXT REFERENCES districts(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS auth_throttle (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS throttle_expiry ON auth_throttle(expires_at);
CREATE TABLE IF NOT EXISTS catalog_releases (id TEXT PRIMARY KEY, installed_at INTEGER NOT NULL);

CREATE TABLE catalog_editors (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX chat_day ON chat_usage(created_at);
CREATE INDEX chat_visitor_time ON chat_usage(visitor_id,created_at);

CREATE TABLE travel_memory (
  owner TEXT PRIMARY KEY, context TEXT NOT NULL CHECK(json_valid(context)), updated_at INTEGER NOT NULL
);
CREATE INDEX memory_expiry ON travel_memory(updated_at);
CREATE TABLE current_itineraries (
  owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, preferences TEXT NOT NULL CHECK(json_valid(preferences)),
  document TEXT NOT NULL CHECK(json_valid(document)), updated_at INTEGER NOT NULL
);
CREATE INDEX trip_expiry ON current_itineraries(updated_at);

