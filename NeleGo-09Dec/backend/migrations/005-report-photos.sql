-- Kept off the list query so queue pagination never loads large binary objects.
CREATE TABLE IF NOT EXISTS observation_photos (
  observation_id text PRIMARY KEY REFERENCES heritage_observations(id) ON DELETE CASCADE,
  image bytea NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 2097152)
);
CREATE INDEX IF NOT EXISTS report_queue_by_time ON heritage_observations(created_at DESC, id);

