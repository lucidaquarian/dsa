-- Two tables rather than one, for one reason: `arrivals` is purged the moment its day has been
-- mailed, and the trailing count has to outlive that. `tally` is one row per reported day — a
-- date and an integer, no personal data — written in the same transaction as the delete that
-- drops the day's rows, so a day can never be both forgotten and uncounted. One row per day
-- whose arrivals have been dropped, which is not the same as one row per day that was mailed:
-- the digest counts a day as it purges it, and the retention backstop counts whatever it drops
-- unreported. An earlier backstop simply deleted, which broke the invariant above.
--
-- A row of exactly DAILY_CAP is a floor rather than a total, because arrivals past the ceiling
-- are refused without being counted. `TRAILING_TOTAL` returns max(n) beside the sum so a reader
-- of that sum can tell which of the two it is holding.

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
