CREATE TABLE living_heritage (
 id text PRIMARY KEY, category text NOT NULL, title text NOT NULL, region text NOT NULL,
 data jsonb NOT NULL, position int NOT NULL
);
