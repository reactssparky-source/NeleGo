-- Keep the original observation and the follow-up log separate for legacy imports.
CREATE TABLE conservation_cases (
 observation_id text PRIMARY KEY REFERENCES heritage_observations(id) ON DELETE CASCADE,
 observed_on date,
 location_note text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','reviewing','follow_up','closed','duplicate')),
 revision integer NOT NULL DEFAULT 0,
 updated_at bigint NOT NULL
);
CREATE INDEX conservation_by_status ON conservation_cases(status,updated_at DESC);
CREATE TABLE conservation_updates (
 observation_id text REFERENCES conservation_cases(observation_id) ON DELETE CASCADE,
 revision integer NOT NULL,
 editor_id text REFERENCES users(id) ON DELETE SET NULL,
 status text NOT NULL,
 note text NOT NULL,
 created_at bigint NOT NULL,
 PRIMARY KEY(observation_id,revision)
);

