// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';

/**
 * Enough of D1 and the mail binding to run `worker/index.ts` for real.
 *
 * The SQL suite next door executes the Worker's statements but drives them itself, so it cannot
 * see a fault in the Worker's *orchestration* — deleting the backstop's counting step left it
 * entirely green. This is the other half: the handlers are called, and what they do to a real
 * SQLite database is what is checked.
 *
 * It is a fake, not an emulator, and the places it differs are the places to distrust a green
 * result: `batch` is a real transaction here, D1's is too, but D1 is a network hop with its own
 * failure modes and its own statement limits. Nothing here times out, rate-limits, or runs out
 * of quota.
 */

export interface SentMail {
  from: string;
  to: string;
  subject: string;
  text: string;
}

interface Row {
  day: string;
  n?: number;
  name?: string;
  email?: string;
  country?: string | null;
  at?: string;
}

/*
 * The two generics below are each used once, which the lint rule dislikes and which is
 * nonetheless the point: this mirrors D1's own API, where the caller names the row shape it
 * expects (`first<{ n: number }>()`). Dropping them would mean changing the Worker to suit its
 * test double, which is backwards.
 */
/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters */
class FakeStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly args: unknown[] = [],
  ) {}

  bind(...args: unknown[]): FakeStatement {
    return new FakeStatement(this.db, this.sql, args);
  }

  run(): { success: true; meta: { changes: number } } {
    const { changes } = this.db.prepare(this.sql).run(...(this.args as never[]));
    return { success: true, meta: { changes: Number(changes) } };
  }

  first<T>(): T | null {
    const row: unknown = this.db.prepare(this.sql).get(...(this.args as never[]));
    return (row ?? null) as T | null;
  }

  all<T>(): { results: T[] } {
    return { results: this.db.prepare(this.sql).all(...(this.args as never[])) as T[] };
  }
}

export class FakeD1 {
  readonly db: DatabaseSync;
  /** Every statement the Worker ran, so a test can assert what it did *not* do. */
  readonly log: string[] = [];
  /** Set to make the next `batch` throw, which is the hard-to-reach failure path. */
  failNextBatch = false;

  constructor(schema: string) {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(schema);
  }

  prepare(sql: string): FakeStatement {
    this.log.push(sql.replace(/\s+/g, ' ').trim().slice(0, 60));
    return new FakeStatement(this.db, sql);
  }

  batch(statements: FakeStatement[]): { success: true }[] {
    if (this.failNextBatch) {
      this.failNextBatch = false;
      throw new Error('D1 batch failed');
    }
    // A real transaction, so a test can tell a partial write from an atomic one.
    this.db.exec('BEGIN');
    try {
      for (const s of statements) s.run();
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return statements.map(() => ({ success: true }));
  }

  rows(table: 'arrivals' | 'tally'): Row[] {
    return this.db.prepare(`SELECT * FROM ${table} ORDER BY day`).all() as unknown as Row[];
  }
}

export class FakeMail {
  readonly sent: SentMail[] = [];
  /** Throws on every send, which is the failure the purge ordering exists to survive. */
  broken = false;

  send(message: SentMail): Promise<void> {
    if (this.broken) return Promise.reject(new Error('Email Service: destination not verified'));
    this.sent.push(message);
    return Promise.resolve();
  }
}

/**
 * A POST to /api/arrival, shaped the way the Worker reads it.
 *
 * The cast is the honest part of the fake: the runtime hands a request carrying a full
 * `cf` object of a dozen fields, and the Worker reads exactly one of them. Constructing the
 * rest would be inventing detail no assertion looks at.
 */
export function arrivalRequest(
  body: unknown,
  country = 'IN',
): Request<unknown, IncomingRequestCfProperties> {
  const req = new Request('https://dsa.abineshsolairaj.com/api/arrival', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  Object.defineProperty(req, 'cf', { value: { country }, configurable: true });
  return req as unknown as Request<unknown, IncomingRequestCfProperties>;
}

/** Any other request the Worker might be handed, typed the same way and for the same reason. */
export function plainRequest(
  path: string,
  init?: RequestInit,
): Request<unknown, IncomingRequestCfProperties> {
  return new Request(`https://dsa.abineshsolairaj.com${path}`, init) as unknown as Request<
    unknown,
    IncomingRequestCfProperties
  >;
}
