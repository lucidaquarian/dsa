import {
  type Arrival,
  buildDigest,
  DAILY_CAP,
  dayKey,
  previousDay,
  RETAIN_DAYS,
  sanitizeCountry,
  sanitizeEmail,
  sanitizeName,
} from './digest';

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
      const seen = await env.ARRIVALS.prepare('SELECT count(*) AS n FROM arrivals WHERE day = ?')
        .bind(day)
        .first<{ n: number }>();
      // Over the ceiling the day still counts — `seen` keeps climbing through the tally table —
      // but no further rows are kept. See DAILY_CAP for why there is a ceiling at all.
      await env.ARRIVALS.prepare(
        'INSERT INTO tally (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1',
      )
        .bind(day)
        .run();
      if ((seen?.n ?? 0) < DAILY_CAP) {
        await env.ARRIVALS.prepare(
          'INSERT INTO arrivals (day, name, email, country, at) VALUES (?, ?, ?, ?, ?)',
        )
          .bind(day, name, email, sanitizeCountry(request.cf?.country), now.toISOString())
          .run();
      }
    } catch {
      /* The door does not depend on this. A database that is down loses a row, not a visitor. */
    }

    return noContent();
  },

  /**
   * Once a day: post yesterday's arrivals, then prune.
   *
   * Yesterday rather than today because the cron fires in the morning and a digest of the hours
   * since midnight would be a digest of almost nothing.
   *
   * Everything is awaited rather than handed to `ctx.waitUntil`. That is for a `fetch` handler
   * that wants to answer first and finish afterwards; a scheduled invocation has nobody waiting
   * on a response, and the runtime keeps it alive for the promise this returns.
   */
  async scheduled(_controller, env): Promise<void> {
    const now = new Date();
    const day = dayKey(previousDay(now));
    const cutoff = dayKey(new Date(now.getTime() - RETAIN_DAYS * 24 * 60 * 60 * 1000));

    const listed = await env.ARRIVALS.prepare(
      'SELECT name, email, country, at FROM arrivals WHERE day = ? ORDER BY at',
    )
      .bind(day)
      .all<Arrival>();
    const rows = listed.results;

    // How many actually arrived that day, which is not always how many were kept.
    const counted = await env.ARRIVALS.prepare('SELECT n FROM tally WHERE day = ?')
      .bind(day)
      .first<{ n: number }>();
    const trailing = await env.ARRIVALS.prepare(
      'SELECT coalesce(sum(n), 0) AS n FROM tally WHERE day >= ?',
    )
      .bind(cutoff)
      .first<{ n: number }>();

    const happened = counted?.n ?? rows.length;
    const digest = buildDigest(
      day,
      rows,
      { days: RETAIN_DAYS, count: trailing?.n ?? rows.length },
      happened > rows.length,
      env.SITE_HOST,
    );

    if (digest !== null) {
      await env.DIGEST.send({
        from: env.DIGEST_FROM,
        to: env.DIGEST_TO,
        subject: digest.subject,
        text: digest.text,
      });
    }

    // Keep the table small, and keep no more of anybody's visit than the trailing count needs.
    // The tally rows are a date and an integer, and stay.
    await env.ARRIVALS.prepare('DELETE FROM arrivals WHERE day < ?').bind(cutoff).run();
  },
} satisfies ExportedHandler<Env>;
