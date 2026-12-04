-- This local edition uses SQLite. No database account or password is needed.
-- The first two columns together prevent duplicate saved places for a visitor.
CREATE TABLE IF NOT EXISTS saved_places (
  visitor_id TEXT NOT NULL,
  destination_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (visitor_id, destination_id)
);

CREATE TABLE IF NOT EXISTS heritage_observations (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  destination_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- The observation limit can find recent submissions without scanning every row.
CREATE INDEX IF NOT EXISTS observations_by_visitor_and_time
  ON heritage_observations (visitor_id, created_at);

-- Only the timestamp and visitor ID of cloud AI requests are counted.
CREATE TABLE IF NOT EXISTS chat_usage (
  id INTEGER PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
