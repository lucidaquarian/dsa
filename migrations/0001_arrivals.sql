-- Two tables rather than one, for one reason: the per-arrival rows are capped and pruned, and
-- the counts must survive both. `tally` is the number of arrivals that happened; `arrivals` is
-- as many of them as are worth keeping. Where they disagree, the digest says so.

CREATE TABLE IF NOT EXISTS arrivals (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  day     TEXT NOT NULL,          -- UTC YYYY-MM-DD, the key the digest groups by
  name    TEXT NOT NULL,          -- whatever the visitor typed; nothing verifies it
  email   TEXT NOT NULL,          -- likewise self-asserted: no mail is ever sent to it
  country TEXT,                   -- two-letter code from Cloudflare; no IP address is stored
  at      TEXT NOT NULL           -- ISO 8601, UTC
);

CREATE INDEX IF NOT EXISTS arrivals_by_day ON arrivals (day);

CREATE TABLE IF NOT EXISTS tally (
  day TEXT PRIMARY KEY,
  n   INTEGER NOT NULL
);
