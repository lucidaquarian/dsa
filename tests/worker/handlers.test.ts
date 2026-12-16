// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/index';
import { DAILY_CAP, RETAIN_DAYS } from '../../worker/digest';
import { arrivalRequest, FakeD1, FakeMail, plainRequest } from './fakeD1';

/**
 * The Worker's handlers, run.
 *
 * `sql.test.ts` executes the statements; this executes the code around them. The difference is
 * not academic — deleting the backstop's counting step passes that suite and fails this one,
 * which is exactly the kind of fault three reviews of this file kept turning up by reading.
 *
 * The bindings are fakes over a real SQLite database (see `fakeD1.ts`), so the SQL is real and
 * the orchestration is real; only the network between them is not.
 */
const SCHEMA = readFileSync('migrations/0001_arrivals.sql', 'utf8');
const DAY = 24 * 60 * 60 * 1000;

let db: FakeD1;
let mail: FakeMail;

function env() {
  return {
    ARRIVALS: db,
    DIGEST: mail,
    DIGEST_FROM: 'digest@example.com',
    DIGEST_TO: 'owner@example.com',
    SITE_HOST: 'dsa.example.com',
  } as unknown as Parameters<NonNullable<typeof worker.fetch>>[1];
}

/** Pins the clock, because every day key the Worker computes comes from `new Date()`. */
function at(iso: string): void {
  vi.setSystemTime(new Date(iso));
}

async function arrive(name: string, email = `${name}@example.com`): Promise<Response> {
  return worker.fetch(arrivalRequest({ name, email }), env());
}

async function runCron(): Promise<void> {
  await worker.scheduled?.({} as never, env());
}

beforeEach(() => {
  db = new FakeD1(SCHEMA);
  mail = new FakeMail();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the arrival endpoint', () => {
  it('records a visitor and answers without a body', async () => {
    at('2026-12-14T09:00:00Z');
    const res = await arrive('Ada');
    expect(res.status).toBe(204);
    expect(db.rows('arrivals')).toEqual([
      expect.objectContaining({
        day: '2026-12-14',
        name: 'Ada',
        email: 'ada@example.com',
        country: 'IN',
      }),
    ]);
  });

  it('refuses anything but POST on the one path it serves', async () => {
    at('2026-12-14T09:00:00Z');
    const get = plainRequest('/api/arrival');
    const res = await worker.fetch(get, env());
    expect(res.status).toBe(405);
    const other = plainRequest('/anything', { method: 'POST' });
    expect((await worker.fetch(other, env())).status).toBe(404);
  });

  it('stores nothing, and still answers 204, when a field is refused', async () => {
    at('2026-12-14T09:00:00Z');
    for (const body of [
      { name: '  ', email: 'a@b.co' },
      { name: 'Ada', email: 'nope' },
      'not json',
      {},
    ]) {
      const res = await worker.fetch(arrivalRequest(body), env());
      expect(res.status).toBe(204);
    }
    expect(db.rows('arrivals')).toHaveLength(0);
  });

  it('writes nothing once the day is full, which is the whole point of the cap', async () => {
    at('2026-12-14T09:00:00Z');
    for (let i = 0; i < DAILY_CAP; i++) await arrive(`v${String(i)}`);
    expect(db.rows('arrivals')).toHaveLength(DAILY_CAP);

    db.log.length = 0;
    await arrive('late');
    // One statement, and it changed nothing. If this ever becomes two, the endpoint is paying a
    // write per request again and D1's account-wide allowance is back in reach of a script.
    expect(db.log).toHaveLength(1);
    expect(db.rows('arrivals')).toHaveLength(DAILY_CAP);
  });

  it('survives a database that is down, and says so rather than failing silently', async () => {
    at('2026-12-14T09:00:00Z');
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(db, 'prepare').mockImplementationOnce(() => {
      throw new Error('D1 unavailable');
    });
    const res = await arrive('Ada');
    expect(res.status).toBe(204);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe('the daily run', () => {
  it('mails yesterday, then purges it, and keeps the count', async () => {
    at('2026-12-14T09:00:00Z');
    await arrive('Ada');
    await arrive('Grace');
    at('2026-12-15T02:37:00Z');
    await runCron();

    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]?.to).toBe('owner@example.com');
    expect(mail.sent[0]?.subject).toBe('AlgoGarden · 2 arrivals on 14 Dec 2026');
    expect(mail.sent[0]?.text).toContain('ada@example.com');

    // The personal data is gone the moment it has been delivered; the count is not.
    expect(db.rows('arrivals')).toHaveLength(0);
    expect(db.rows('tally')).toEqual([expect.objectContaining({ day: '2026-12-14', n: 2 })]);
  });

  it('sends nothing on a day nobody came', async () => {
    at('2026-12-15T02:37:00Z');
    await runCron();
    expect(mail.sent).toHaveLength(0);
  });

  it('never mails today, only days that are finished', async () => {
    at('2026-12-15T01:00:00Z');
    await arrive('Ada');
    at('2026-12-15T02:37:00Z');
    await runCron();
    expect(mail.sent).toHaveLength(0);
    expect(db.rows('arrivals')).toHaveLength(1);
  });

  /*
   * The ordering the whole design rests on. Before purge-on-send, a failing mail threw past the
   * prune: the digest was lost with no retry and retention silently stopped applying.
   */
  it('keeps the rows when the mail fails, and delivers them the next day', async () => {
    at('2026-12-14T09:00:00Z');
    await arrive('Ada');

    mail.broken = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    at('2026-12-15T02:37:00Z');
    await runCron();
    expect(mail.sent).toHaveLength(0);
    expect(db.rows('arrivals')).toHaveLength(1);
    expect(db.rows('tally')).toHaveLength(0);
    expect(err).toHaveBeenCalled();
    err.mockRestore();

    mail.broken = false;
    at('2026-12-16T02:37:00Z');
    await runCron();
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]?.subject).toContain('14 Dec 2026');
    expect(db.rows('arrivals')).toHaveLength(0);
  });

  it('one bad day does not stop the others', async () => {
    at('2026-12-12T09:00:00Z');
    await arrive('Ada');
    at('2026-12-13T09:00:00Z');
    await arrive('Grace');

    // The first day's purge fails; the second must still be mailed and purged.
    db.failNextBatch = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    at('2026-12-14T02:37:00Z');
    await runCron();
    err.mockRestore();

    expect(mail.sent.map((m) => m.subject)).toEqual([
      expect.stringContaining('12 Dec 2026'),
      expect.stringContaining('13 Dec 2026'),
    ]);
    // 12 Dec was mailed but not purged, so it is still pending — the known resend path.
    expect(db.rows('arrivals').map((r) => r.day)).toEqual(['2026-12-12']);
  });

  it('counts what the backstop drops, so a day is never forgotten and uncounted', async () => {
    at('2026-11-01T09:00:00Z');
    await arrive('Old');
    mail.broken = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    // Far enough past retention that the backstop reaches it.
    at(new Date(Date.parse('2026-11-01T09:00:00Z') + (RETAIN_DAYS + 2) * DAY).toISOString());
    await runCron();
    err.mockRestore();

    expect(db.rows('arrivals')).toHaveLength(0);
    // THE assertion this file exists for: deleting the counting step from the backstop leaves
    // tests/worker/sql.test.ts entirely green and fails here.
    expect(db.rows('tally')).toEqual([expect.objectContaining({ day: '2026-11-01', n: 1 })]);
  });

  it('reports a capped day as a floor rather than a total', async () => {
    at('2026-12-14T09:00:00Z');
    for (let i = 0; i < DAILY_CAP + 5; i++) await arrive(`v${String(i)}`);
    at('2026-12-15T02:37:00Z');
    await runCron();

    const text = mail.sent[0]?.text ?? '';
    expect(text).toContain(`The day reached the cap of ${String(DAILY_CAP)}`);
    expect(text).toContain('were not counted either');
    expect(text).toContain(`at least ${String(DAILY_CAP)} arrivals in the last 30 days.`);
    // Hedged in the subject too, which is the only line a reader sees unopened.
    expect(mail.sent[0]?.subject).toBe(
      `AlgoGarden · at least ${String(DAILY_CAP)} arrivals on 14 Dec 2026`,
    );
  });

  it("hedges later days' totals once a capped day is in the window", async () => {
    /*
     * The regression a third review caught by running it. A capped day is stored as exactly
     * DAILY_CAP and then purged, so its row is indistinguishable from a day that genuinely had
     * that many — and every later digest summed that floor and printed it as fact. Measured at
     * the time: 210 reported where the truth was 510.
     */
    at('2026-12-10T09:00:00Z');
    for (let i = 0; i < DAILY_CAP + 300; i++) await arrive(`v${String(i)}`);
    at('2026-12-11T02:37:00Z');
    await runCron();
    expect(mail.sent[0]?.text).toContain(`at least ${String(DAILY_CAP)} arrivals in the last`);

    at('2026-12-15T09:00:00Z');
    for (let i = 0; i < 10; i++) await arrive(`w${String(i)}`);
    at('2026-12-16T02:37:00Z');
    await runCron();

    const later = mail.sent[1]?.text ?? '';
    // 200 + 10. Not the truth — the truth is 510 — which is exactly why it may not be stated
    // as one. This day was not itself capped, so nothing else in the mail hedges.
    expect(later).toContain(`at least ${String(DAILY_CAP + 10)} arrivals in the last 30 days.`);
    expect(later).not.toContain('the cap');
  });

  it('adds the trailing days up across several reports', async () => {
    at('2026-12-12T09:00:00Z');
    await arrive('a');
    at('2026-12-13T02:37:00Z');
    await runCron();
    at('2026-12-13T09:00:00Z');
    await arrive('b');
    await arrive('c');
    at('2026-12-14T02:37:00Z');
    await runCron();

    // 1 counted from the 12th, plus the 13th's own 2.
    expect(mail.sent[1]?.text).toContain('3 arrivals in the last 30 days.');
  });
});
