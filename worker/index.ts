import {
  type Arrival,
  buildDigest,
  DAILY_CAP,
  dayKey,
  MAX_DIGESTS_PER_RUN,
  windowStart,
  RETAIN_DAYS,
  sanitizeCountry,
  sanitizeEmail,
  sanitizeName,
} from './digest';
import {
  ARRIVALS_FOR_DAY,
  COUNT_DAY,
  DELETE_BEFORE,
  DELETE_DAY,
  INSERT_ARRIVAL,
  PENDING_DAYS,
  STALE_DAYS,
  TRAILING_TOTAL,
} from './sql';

/**
 * The only server this site has.
 *
 * Everything else is static files, and stays static: `run_worker_first` in `wrangler.jsonc`
 * names `/api/*` and nothing else, so a request for a page or a chunk is still a file lookup
 * that never invokes this script. That matters for more than tidiness — static asset requests
 * are free and unlimited on every plan, while Worker invocations are metered, so keeping the
 * site's own traffic out of here is what keeps the bill at nothing.
 *
 * It does two things: write down that somebody arrived, and once a day post that list on.
 */
export interface Env {
  ARRIVALS: D1Database;
  DIGEST: SendEmail;
  /** The address the digest is sent from. Must be on a domain onboarded to Email Service. */
  DIGEST_FROM: string;
  /** Where the digest goes. A secret, so that a personal address is not committed to the repo. */
  DIGEST_TO: string;
  /** Named in the mail so it is obvious which site is talking. */
  SITE_HOST: string;
}

function noContent(): Response {
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api/arrival') return new Response(null, { status: 404 });
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { allow: 'POST' } });
    }

    let name: string | null = null;
    let email: string | null = null;
    try {
      const body: unknown = await request.json();
      const field = (k: string): unknown =>
        typeof body === 'object' && body !== null ? Reflect.get(body, k) : null;
      name = sanitizeName(field('name'));
      email = sanitizeEmail(field('email'));
    } catch {
      name = null;
      email = null;
    }
    // A malformed body is not an error worth telling the page about. The page has already let
    // the visitor in by the time this is called and there is nothing it could do with a 400.
    if (name === null || email === null) return noContent();

    const now = new Date();
    const day = dayKey(now);

    try {
      /*
       * One statement, and the cap is inside it.
       *
       * This was a `SELECT count(*)`, then an unconditional `tally` write, then a conditional
       * insert — three round trips with the ceiling checked in between. Two things were wrong
       * with that. The check was not atomic, so forty requests arriving together at 199 all
       * read 199 and all inserted. And the ceiling bounded stored rows while the `tally` write
       * above it ran for every request forever, so the endpoint — public, unauthenticated, no
       * rate limit — could be driven to burn D1's account-wide daily write allowance and take
       * every database in the account down with it until midnight UTC.
       *
       * `INSERT ... SELECT ... WHERE (SELECT count(*) ...) < ?` evaluates the count and the
       * insert in one statement, so the cap cannot be raced past, and a day that is already
       * full costs one read and no writes at all.
       */
      await env.ARRIVALS.prepare(INSERT_ARRIVAL)
        // `day` twice: once for the row and once for the day the ceiling is counted over. See
        // the placeholder note in `worker/sql.ts`.
        .bind(
          day,
          name,
          email,
          sanitizeCountry(request.cf?.country),
          now.toISOString(),
          day,
          DAILY_CAP,
        )
        .run();
    } catch (err) {
      // The door does not depend on this: a database that is down loses a row, not a visitor.
      // It does not get to be silent about it, though. This is the newest and least-exercised
      // statement in the project, and a bare `catch {}` here would make a broken binding, a
      // schema that was never migrated and a spent write quota all look exactly like a quiet
      // afternoon. `wrangler tail` is the only place this shows up, so it has to show up.
      console.error('arrival not recorded', err);
    }

    return noContent();
  },

  /**
   * Once a day: post every finished day that has not been posted yet, then purge what was sent.
   *
   * Purging is what marks a day reported. That is the whole design, and three things fall out
   * of it. A visitor's name and address live in the database for hours rather than the thirty
   * days the old retention sweep allowed, which is the only part of this that holds anybody
   * else's personal data. A morning where the mail fails is no longer lost — the rows stay, so
   * the next run finds them and tries again, where before the send threw, the handler died
   * before the prune, and that day's digest was gone for good while retention silently stopped
   * applying forever. And `tally` is written once per day at purge time instead of once per
   * request, which is what lets the arrival endpoint cost no writes at all on a full day.
   */
  async scheduled(_controller, env): Promise<void> {
    const today = dayKey(new Date());

    const pending = await env.ARRIVALS.prepare(PENDING_DAYS).bind(today).all<{ day: string }>();

    // Newest first and bounded: after a long silence this should not open with a week of mail.
    // Anything older than the backstop below is dropped unreported rather than sent late.
    const days = pending.results.map((r) => r.day).slice(-MAX_DIGESTS_PER_RUN);

    for (const day of days) {
      try {
        const listed = await env.ARRIVALS.prepare(ARRIVALS_FOR_DAY).bind(day).all<Arrival>();
        const rows = listed.results;
        if (rows.length === 0) continue;

        // The trailing window ends on the day being reported, not on today, and `tally` holds
        // only days already purged — so this day's own rows are added rather than looked up.
        // `windowStart` is what counts both ends, so RETAIN_DAYS goes in undecremented.
        const from = windowStart(day, RETAIN_DAYS);
        const earlier = await env.ARRIVALS.prepare(TRAILING_TOTAL)
          .bind(from, day)
          .first<{ n: number; peak: number }>();

        const digest = buildDigest(
          day,
          rows,
          {
            days: RETAIN_DAYS,
            count: (earlier?.n ?? 0) + rows.length,
            // A floor if *any* day in the window was capped, not only this one. A capped day
            // keeps its floor in `tally` long after its own mail has gone out, and every later
            // digest sums it; hedging only the day being reported left the next thirty days of
            // trailing figures stated as fact.
            floor: rows.length >= DAILY_CAP || (earlier?.peak ?? 0) >= DAILY_CAP,
          },
          // The cap, measured against the cap — not against a disagreement between two tables,
          // which was also true when a single insert failed and made the mail announce a flood
          // over a list of three people.
          rows.length >= DAILY_CAP,
          env.SITE_HOST,
        );
        if (digest === null) continue;

        await env.DIGEST.send({
          from: env.DIGEST_FROM,
          to: env.DIGEST_TO,
          subject: digest.subject,
          text: digest.text,
        });

        // Only once the mail is away: keep the count, drop the people. One transaction, so a
        // day can never be both forgotten and uncounted.
        await env.ARRIVALS.batch([
          env.ARRIVALS.prepare(COUNT_DAY).bind(day, rows.length),
          env.ARRIVALS.prepare(DELETE_DAY).bind(day),
        ]);
      } catch (err) {
        // One bad day must not stop the others, and must not stop the backstop below.
        //
        // The rows stay either way, so tomorrow tries again — but *what* tomorrow does depends
        // on which half failed, and mail is not idempotent. A failed send is clean: nothing
        // went out, the retry is the first delivery. A failed purge is not: the mail is already
        // away and the rows that mark the day unreported are still there, so tomorrow sends the
        // same digest again. That is the lesser of the two evils against losing it, but it is
        // worth being able to tell the two apart in `wrangler tail` at 3am.
        console.error(`arrivals digest failed for ${day}`, err);
      }
    }

    const cutoff = dayKey(new Date(Date.now() - RETAIN_DAYS * 24 * 60 * 60 * 1000));

    /*
     * Backstop. Anything that has failed to send for this long is dropped rather than kept
     * indefinitely: the retention promise outranks the digest.
     *
     * It counts before it deletes, in one transaction. The first version of this simply
     * deleted, which quietly broke the one invariant the schema comment states — that a day
     * can never be both forgotten and uncounted. A persistently failing mail binding would
     * have dropped thirty days of arrivals that then appeared in no digest and in no total,
     * and nothing would have said so.
     */
    const stale = await env.ARRIVALS.prepare(STALE_DAYS)
      .bind(cutoff)
      .all<{ day: string; n: number }>();

    if (stale.results.length > 0) {
      console.error(
        `dropping ${String(stale.results.length)} unreported day(s) past retention`,
        stale.results.map((r) => `${r.day}:${String(r.n)}`).join(' '),
      );
    }

    await env.ARRIVALS.batch([
      ...stale.results.map((r) => env.ARRIVALS.prepare(COUNT_DAY).bind(r.day, r.n)),
      env.ARRIVALS.prepare(DELETE_BEFORE).bind(cutoff),
    ]);
  },
} satisfies ExportedHandler<Env>;
