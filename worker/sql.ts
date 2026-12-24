/**
 * Every statement the Worker runs, in one place.
 *
 * They live here rather than inline so that `tests/worker/sql.test.ts` can execute the exact
 * strings that ship against a real SQLite engine. That is not a nicety: this is the only code
 * in the project with no runtime of its own in the test suite, and reasoning about SQL is how
 * you convince yourself a statement is right and then find out it was not.
 */

/**
 * The cap lives inside the insert.
 *
 * Every placeholder in this file is a bare `?`, bound by position, and that is a portability
 * rule rather than a style one. This statement used `?1 … ?6` so that `?1` could stand for the
 * day in two places; D1 binds that correctly and so does the `node:sqlite` on some versions of
 * Node, which is exactly what made it dangerous — the test suite was green on one machine and
 * failed on another with SQLITE_RANGE, on twenty tests, for a statement that ships. Passing the
 * day twice costs one argument and works everywhere.
 *
 * `INSERT ... SELECT <exprs> WHERE <cond>` with no FROM yields one row when the condition holds
 * and none when it does not, so the count and the write are evaluated together and the ceiling
 * cannot be raced past. It also means a day that is already full costs a read and no write at
 * all, which matters because the endpoint is public and D1's write allowance is account-wide.
 */
export const INSERT_ARRIVAL = `
  INSERT INTO arrivals (day, name, email, country, at)
  SELECT ?, ?, ?, ?, ?
  WHERE (SELECT count(*) FROM arrivals WHERE day = ?) < ?`;

/** Days with rows still in them. Rows are the record of "not yet reported". */
export const PENDING_DAYS = 'SELECT DISTINCT day FROM arrivals WHERE day < ? ORDER BY day';

export const ARRIVALS_FOR_DAY =
  'SELECT name, email, country, at FROM arrivals WHERE day = ? ORDER BY at';

/**
 * The trailing figure, over days already purged. Both ends inclusive.
 *
 * `peak` comes back with it because a sum alone cannot say whether it is a total or a floor. A
 * capped day is stored as exactly DAILY_CAP — the arrivals past the ceiling are refused and
 * never counted — so once purged its row is indistinguishable from a day that genuinely had
 * that many. Without this, a capped day's floor was summed into the next thirty days of
 * trailing totals and printed as fact: 210 where the truth was 510.
 */
export const TRAILING_TOTAL =
  'SELECT coalesce(sum(n), 0) AS n, coalesce(max(n), 0) AS peak FROM tally WHERE day >= ? AND day <= ?';

/**
 * Additive rather than a plain insert. In the normal flow a day is counted exactly once, so the
 * two are equivalent — but the backstop can also count a day the digest never reached, and
 * `excluded.n` keeps that correct instead of silently replacing a figure.
 */
export const COUNT_DAY =
  'INSERT INTO tally (day, n) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET n = n + excluded.n';

export const DELETE_DAY = 'DELETE FROM arrivals WHERE day = ?';

export const STALE_DAYS = 'SELECT day, count(*) AS n FROM arrivals WHERE day < ? GROUP BY day';

export const DELETE_BEFORE = 'DELETE FROM arrivals WHERE day < ?';
