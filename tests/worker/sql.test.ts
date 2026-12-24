// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { DAILY_CAP, RETAIN_DAYS, windowStart } from '../../worker/digest';
import {
  ARRIVALS_FOR_DAY,
  COUNT_DAY,
  DELETE_BEFORE,
  DELETE_DAY,
  INSERT_ARRIVAL,
  PENDING_DAYS,
  STALE_DAYS,
  TRAILING_TOTAL,
} from '../../worker/sql';

/**
 * The Worker's SQL, executed.
 *
 * Everything else about `worker/index.ts` is beyond this suite — there is no D1 and no mail
 * binding here — but the SQL is not, and it was the part most worth worrying about: the only
 * code in the project with no runtime at all, written against a database nobody had run it on.
 * SQLite is a Node builtin, the schema is the real migration, and the statements are imported
 * from the module the Worker imports, so what is exercised here is what deploys.
 *
 * The cap is lowered for these tests only — the statement takes it as a bound parameter, which
 * is the one thing that lets a ceiling of 200 be checked without inserting 200 rows.
 */
const CAP = 5;

let db: DatabaseSync;

/**
 * node:sqlite reports `changes` as `number | bigint`: it only widens past 2^53, which a row
 * count here never reaches, but the union is honoured rather than asserted away.
 */
function arrive(day: string, name: string, cap = CAP): number {
  const { changes } = db
    .prepare(INSERT_ARRIVAL)
    .run(day, name, `${name}@example.com`, 'IN', `${day}T08:00:00Z`, day, cap);
  return Number(changes);
}

function countOn(day: string): number {
  return (db.prepare('SELECT count(*) AS n FROM arrivals WHERE day = ?').get(day) as { n: number })
    .n;
}

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(readFileSync('migrations/0001_arrivals.sql', 'utf8'));
});

describe('the schema and the statements', () => {
  it('applies, and every statement the Worker runs is valid against it', () => {
    for (const sql of [
      INSERT_ARRIVAL,
      PENDING_DAYS,
      ARRIVALS_FOR_DAY,
      TRAILING_TOTAL,
      COUNT_DAY,
      DELETE_DAY,
      STALE_DAYS,
      DELETE_BEFORE,
    ]) {
      expect(() => db.prepare(sql)).not.toThrow();
    }
  });

  it('has the columns the Worker writes, in the shape it writes them', () => {
    expect(arrive('2026-12-14', 'Ada')).toBe(1);
    const row = db.prepare(ARRIVALS_FOR_DAY).get('2026-12-14') as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(['at', 'country', 'email', 'name']);
  });
});

describe('the cap, which lives inside the insert', () => {
  it('stops at exactly the ceiling and not one row later', () => {
    const changes = Array.from({ length: CAP + 3 }, (_, i) =>
      arrive('2026-12-14', `v${String(i)}`),
    );
    expect(changes).toEqual([1, 1, 1, 1, 1, 0, 0, 0]);
    expect(countOn('2026-12-14')).toBe(CAP);
  });

  it('writes nothing at all once the day is full', () => {
    for (let i = 0; i < CAP; i++) arrive('2026-12-14', `v${String(i)}`);
    // `changes === 0` is the thing that matters: an over-cap request costs a read and no write,
    // which is what keeps a public endpoint from spending D1's account-wide write allowance.
    expect(arrive('2026-12-14', 'late')).toBe(0);
    expect(arrive('2026-12-14', 'later')).toBe(0);
  });

  it('counts only its own day, so one busy day cannot shut out the next', () => {
    for (let i = 0; i < CAP + 2; i++) arrive('2026-12-14', `v${String(i)}`);
    expect(arrive('2026-12-15', 'Grace')).toBe(1);
    expect(countOn('2026-12-15')).toBe(1);
  });

  it('is one statement, so the count cannot be read before another request inserts', () => {
    // Two round trips could both read CAP-1 and both insert. One statement cannot: SQLite
    // evaluates the subquery and the insert together. Run at the boundary to prove the shape.
    for (let i = 0; i < CAP - 1; i++) arrive('2026-12-14', `v${String(i)}`);
    expect(arrive('2026-12-14', 'last')).toBe(1);
    expect(arrive('2026-12-14', 'over')).toBe(0);
    expect(countOn('2026-12-14')).toBe(CAP);
  });
});

describe('counting a day, and the trailing total', () => {
  it('adds rather than replaces, so the backstop can count what the digest missed', () => {
    db.prepare(COUNT_DAY).run('2026-12-14', 5);
    db.prepare(COUNT_DAY).run('2026-12-14', 2);
    expect(
      (db.prepare('SELECT n FROM tally WHERE day = ?').get('2026-12-14') as { n: number }).n,
    ).toBe(7);
  });

  it('sums a window that includes both of its ends', () => {
    for (const [d, n] of [
      ['2026-11-15', 1],
      ['2026-12-13', 4],
      ['2026-12-14', 8],
      ['2026-11-14', 99],
    ] as const) {
      db.prepare(COUNT_DAY).run(d, n);
    }
    // Both ends counted: 15 Nov to 14 Dec is thirty days, so the window opens twenty-nine back
    // and not thirty. Getting that wrong by one is how a "last 30 days" figure quietly becomes
    // a last-31-days figure, which is a bug this file exists to have already caught once.
    const from = windowStart('2026-12-14', RETAIN_DAYS);
    expect(from).toBe('2026-11-15');
    const total = (db.prepare(TRAILING_TOTAL).get(from, '2026-12-14') as { n: number }).n;
    // 1 + 4 + 8. The 99 sits one day outside the window and must not be counted.
    expect(total).toBe(13);
  });
});

describe('what the digest run does to the table', () => {
  it('lists pending days oldest first, and the bounded slice takes the newest', () => {
    for (const d of ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']) arrive(d, 'x');
    const pending = (db.prepare(PENDING_DAYS).all('2026-12-13') as { day: string }[]).map(
      (r) => r.day,
    );
    expect(pending).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    // `slice(-3)` on an ascending list is the three newest, which is what the Worker intends
    // and what its comment claims.
    expect(pending.slice(-3)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
  });

  it('purging a day leaves the others and takes it out of pending', () => {
    arrive('2026-12-13', 'a');
    arrive('2026-12-14', 'b');
    db.prepare(DELETE_DAY).run('2026-12-13');
    expect(countOn('2026-12-13')).toBe(0);
    expect(countOn('2026-12-14')).toBe(1);
  });

  it('the backstop can count what it is about to drop', () => {
    arrive('2026-11-01', 'old1');
    arrive('2026-11-01', 'old2');
    arrive('2026-11-02', 'old3');
    arrive('2026-12-14', 'recent');

    const stale = db.prepare(STALE_DAYS).all('2026-12-01') as { day: string; n: number }[];
    expect(stale).toEqual([
      { day: '2026-11-01', n: 2 },
      { day: '2026-11-02', n: 1 },
    ]);
    for (const r of stale) db.prepare(COUNT_DAY).run(r.day, r.n);
    db.prepare(DELETE_BEFORE).run('2026-12-01');

    // Dropped from `arrivals`, kept in `tally`: a day is never both forgotten and uncounted,
    // which is what the schema comment promises and what the first backstop quietly broke.
    expect(countOn('2026-11-01')).toBe(0);
    expect(countOn('2026-12-14')).toBe(1);
    const total = (db.prepare(TRAILING_TOTAL).get('2026-11-01', '2026-11-02') as { n: number }).n;
    expect(total).toBe(3);
  });

  it('a whole lifecycle: arrive, report, purge, and the total still knows', () => {
    for (let i = 0; i < 3; i++) arrive('2026-12-13', `v${String(i)}`);
    for (let i = 0; i < 2; i++) arrive('2026-12-14', `w${String(i)}`);

    // Day 13 is reported: counted and purged, exactly as the Worker's batch does it.
    const rows = db.prepare(ARRIVALS_FOR_DAY).all('2026-12-13');
    expect(rows).toHaveLength(3);
    db.prepare(COUNT_DAY).run('2026-12-13', rows.length);
    db.prepare(DELETE_DAY).run('2026-12-13');

    expect(countOn('2026-12-13')).toBe(0);
    const pending = (db.prepare(PENDING_DAYS).all('2026-12-15') as { day: string }[]).map(
      (r) => r.day,
    );
    expect(pending).toEqual(['2026-12-14']);

    // Day 14's own digest: the trailing figure is `tally` for earlier days plus its own rows.
    const earlier = (
      db.prepare(TRAILING_TOTAL).get(windowStart('2026-12-14', RETAIN_DAYS), '2026-12-14') as {
        n: number;
      }
    ).n;
    expect(earlier + 2).toBe(5);
  });
});

describe('the placeholders these statements use', () => {
  it('binds by position with a bare ?, never by number', () => {
    // This is the one assertion in the file that does not run SQL, and it is here because
    // running SQL is what failed to catch the bug it guards.
    //
    // `INSERT_ARRIVAL` used `?1 … ?6` so that `?1` could stand for the day twice. D1 binds that
    // correctly, and so does the `node:sqlite` built into some versions of Node — so the suite
    // was green on one machine and failed on another with SQLITE_RANGE, on twenty tests, for a
    // statement that ships. A behavioural test cannot catch that, because it passes wherever it
    // is run by the person who wrote it. Reading the strings can.
    const statements = {
      ARRIVALS_FOR_DAY,
      COUNT_DAY,
      DELETE_BEFORE,
      DELETE_DAY,
      INSERT_ARRIVAL,
      PENDING_DAYS,
      STALE_DAYS,
      TRAILING_TOTAL,
    };
    const numbered = Object.entries(statements)
      .filter(([, sql]) => /\?\d/.test(sql))
      .map(([name]) => name);
    expect(numbered).toEqual([]);
  });
});

describe('the cap the Worker actually ships', () => {
  it('is the real DAILY_CAP, not the small one these tests use', () => {
    // Guards against the suite passing on a cap that production does not have.
    expect(DAILY_CAP).toBeGreaterThan(CAP);
    for (let i = 0; i < DAILY_CAP; i++) arrive('2026-12-14', `v${String(i)}`, DAILY_CAP);
    expect(countOn('2026-12-14')).toBe(DAILY_CAP);
    expect(arrive('2026-12-14', 'over', DAILY_CAP)).toBe(0);
  });
});
