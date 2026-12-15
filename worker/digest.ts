/**
 * The parts of the arrivals digest that are worth testing, kept away from the runtime.
 *
 * `worker/index.ts` is the thin shell around these: it talks to D1 and to the mail binding and
 * does nothing else, because neither can run under this repository's test setup. Everything
 * that can be got wrong — what counts as a name, which day a row belongs to, what the mail
 * actually says — lives here, where `tests/worker/digest.test.ts` can reach it.
 */

import { NAME_MAX } from '../src/lib/visitorInput';

export { EMAIL_MAX, NAME_MAX, sanitizeEmail, sanitizeName } from '../src/lib/visitorInput';

/** Rows kept before the digest prunes them. Thirty days is enough for the trailing count. */
export const RETAIN_DAYS = 30;

/**
 * The most arrivals recorded in one day. The endpoint is public and unauthenticated — it has to
 * be, there is nobody to authenticate — so without a ceiling one script could write until the
 * database filled. At the ceiling the day is still *counted* correctly; it just stops storing
 * individual rows, and the digest says so rather than quietly under-reporting.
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

/** The UTC day before the given one. */
export function previousDay(at: Date): Date {
  return new Date(at.getTime() - 24 * 60 * 60 * 1000);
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
  trailing: { days: number; count: number },
  capped: boolean,
  host: string,
): Digest | null {
  if (arrivals.length === 0) return null;

  const n = arrivals.length;
  const subject = `AlgoGarden · ${String(n)} ${n === 1 ? 'arrival' : 'arrivals'} on ${readable(day)}`;

  const width = Math.min(NAME_MAX, Math.max(...arrivals.map((a) => a.name.length)));
  const rows = arrivals.map((a) => {
    const time = a.at.slice(11, 16);
    const where = a.country === null ? '' : `  ${a.country}`;
    return `  ${time}  ${a.name.padEnd(width)}  ${a.email}${where}`;
  });

  const lines = [
    `${String(n)} ${n === 1 ? 'person' : 'people'} opened AlgoGarden on ${readable(day)}.`,
    '',
    ...rows,
    '',
  ];

  if (capped) {
    lines.push(
      `Only the first ${String(DAILY_CAP)} of the day are listed — the cap was reached, so there`,
      'may have been more. That usually means a script rather than people.',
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
    `${String(trailing.count)} ${trailing.count === 1 ? 'arrival' : 'arrivals'} in the last ${String(trailing.days)} days.`,
    host,
  );

  return { subject, text: lines.join('\n') };
}
