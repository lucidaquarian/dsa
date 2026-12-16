/**
 * The parts of the arrivals digest that are worth testing, kept away from the runtime.
 *
 * What the mail says, and the day arithmetic behind it. The statements live in `./sql`, and
 * `worker/index.ts` is the shell that puts the two together.
 *
 * This file was once described as holding "everything that can be got wrong", because D1 and
 * the mail binding could not run here. They can now: `tests/worker/sql.test.ts` executes the
 * statements against a real SQLite database and `tests/worker/handlers.test.ts` drives both
 * handlers through fake bindings over one. So this is the formatting half, no longer the only
 * tested half.
 */

import { NAME_MAX } from '../src/lib/visitorInput';

export { EMAIL_MAX, NAME_MAX, sanitizeEmail, sanitizeName } from '../src/lib/visitorInput';

/** Rows kept before the digest prunes them. Thirty days is enough for the trailing count. */
export const RETAIN_DAYS = 30;

/**
 * The most arrivals recorded in one day. The endpoint is public and unauthenticated — it has to
 * be, there is nobody to authenticate — so without a ceiling one script could write until the
 * database filled, or until D1's account-wide daily write allowance was spent.
 *
 * At the ceiling the day stops being counted as well as stored, and that is deliberate rather
 * than an oversight. Counting the overflow means a write per over-cap request, which is exactly
 * the cost the ceiling exists to refuse. So a capped day's figures are a floor, not a total,
 * and `buildDigest` hedges every figure it prints from one — the subject, the opening sentence
 * and the trailing total — because a reader who only sees the subject line should not be given
 * a number that is not true. An earlier version of this comment promised the day was "still
 * counted correctly"; it was, by a per-request write, and that write was the hole. A later one
 * promised every line said "at least" while only the last of the three did.
 */
export const DAILY_CAP = 200;

/**
 * The most digests one run will send. A day is reported when its rows are purged, so a stretch
 * where the mail kept failing leaves a stretch of unreported days — and the morning it recovers
 * should not open with a week of separate messages.
 */
export const MAX_DIGESTS_PER_RUN = 3;

export interface Arrival {
  name: string;
  email: string;
  country: string | null;
  at: string;
}

/** A two-letter country code, or null. Country only: an IP address is not recorded anywhere. */
export function sanitizeCountry(raw: unknown): string | null {
  return typeof raw === 'string' && /^[A-Z]{2}$/.test(raw) ? raw : null;
}

/** The UTC day a timestamp belongs to, as `YYYY-MM-DD`. The cron fires in UTC, so this does too. */
export function dayKey(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/**
 * The first day of a window of `days` that ends on `day`, inclusive of both ends.
 *
 * This replaced a `previousDay` helper that the rewritten digest no longer calls. Keeping that
 * one would have meant three boundary tests guarding a function nothing runs while the
 * arithmetic that took its place had none — so the tests moved here with the job.
 */
export function windowStart(day: string, days: number): string {
  const end = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(end)) return day;
  return dayKey(new Date(end - (days - 1) * 24 * 60 * 60 * 1000));
}

function readable(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return day;
  const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return `${String(d)} ${MONTHS[m - 1] ?? String(m)} ${String(y)}`;
}

export interface Digest {
  subject: string;
  text: string;
}

/**
 * The mail for one day, or `null` when nobody came.
 *
 * A digest for a day with no arrivals is not worth sending: a daily mail that says "nothing
 * happened" is a mail you stop opening, and once you stop opening it you also stop noticing the
 * ones that say something. Silence is the signal for zero.
 */
export function buildDigest(
  day: string,
  arrivals: Arrival[],
  trailing: { days: number; count: number; floor: boolean },
  capped: boolean,
  host: string,
): Digest | null {
  if (arrivals.length === 0) return null;

  const n = arrivals.length;
  // Hedged wherever a capped figure is printed, and in the subject first: that is the line a
  // reader sees without opening anything, and an unqualified "200 arrivals" there is a number
  // the body then spends four lines contradicting.
  const least = capped ? 'at least ' : '';
  const subject = `AlgoGarden · ${least}${String(n)} ${n === 1 ? 'arrival' : 'arrivals'} on ${readable(day)}`;

  const width = Math.min(NAME_MAX, Math.max(...arrivals.map((a) => a.name.length)));
  const rows = arrivals.map((a) => {
    const time = a.at.slice(11, 16);
    const where = a.country === null ? '' : `  ${a.country}`;
    return `  ${time}  ${a.name.padEnd(width)}  ${a.email}${where}`;
  });

  const lines = [
    `${least}${String(n)} ${n === 1 ? 'person' : 'people'} opened AlgoGarden on ${readable(day)}.`,
    '',
    ...rows,
    '',
  ];

  if (capped) {
    lines.push(
      `The day reached the cap of ${String(DAILY_CAP)}, so there may have been more arrivals`,
      'than this. Any there were are not listed and were not counted either: counting them',
      'would cost a write apiece, which is the cost the cap exists to refuse.',
      '',
    );
  }

  lines.push(
    // Said in the mail itself, every time, because it is the thing most easily forgotten about
    // these numbers: the sign-in screen has no accounts behind it and checks nothing.
    // Repeated every single day, because it is the thing most easily forgotten about this
    // list: no mail was sent to any of these addresses, nobody clicked a link, and so an
    // address here is a claim and not a fact. Treating the list as a mailing list would be
    // mailing strangers who never confirmed anything.
    'Names and addresses are whatever each visitor typed. Nothing confirms them — no mail',
    'was sent to any of them — and the same person arriving twice is two rows.',
    '',
    `${trailing.floor ? 'at least ' : ''}${String(trailing.count)} ${trailing.count === 1 ? 'arrival' : 'arrivals'} in the last ${String(trailing.days)} days.`,
    host,
  );

  return { subject, text: lines.join('\n') };
}
