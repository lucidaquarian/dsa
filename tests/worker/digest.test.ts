import { describe, expect, it } from 'vitest';
import {
  type Arrival,
  buildDigest,
  DAILY_CAP,
  dayKey,
  NAME_MAX,
  EMAIL_MAX,
  windowStart,
  sanitizeCountry,
  sanitizeEmail,
  sanitizeName,
} from '../../worker/digest';

const HOST = 'dsa.abineshsolairaj.com';
const trailing = { days: 30, count: 47, floor: false };
/** A window that contains a capped day, whether or not the day being reported is one. */
const trailingFloor = { days: 30, count: 47, floor: true };

function arrival(name: string, at: string, country: string | null = 'IN'): Arrival {
  return { name, email: `${name.toLowerCase().replace(/ /g, '.')}@example.com`, country, at };
}

describe('what counts as a name', () => {
  it('keeps an ordinary one', () => {
    expect(sanitizeName('Ada')).toBe('Ada');
    expect(sanitizeName('  Grace Hopper  ')).toBe('Grace Hopper');
  });

  it('refuses nothing, whitespace, and anything that is not a string', () => {
    for (const bad of ['', '   ', '\t\n', null, undefined, 42, {}, []]) {
      expect(sanitizeName(bad)).toBeNull();
    }
  });

  it('caps the length, whatever the client did', () => {
    const long = 'n'.repeat(NAME_MAX + 50);
    expect(sanitizeName(long)).toHaveLength(NAME_MAX);
  });

  /*
   * The one that is a real defect rather than tidiness. The digest is plain text laid out in
   * columns, so a name carrying a newline would be stored and later printed as an extra row —
   * a visitor could write their own lines into the mail. Control characters are flattened
   * before anything else happens to the value.
   */
  it('refuses to let a name write its own line in the mail', () => {
    expect(sanitizeName('Ada\nBob')).toBe('Ada Bob');
    // `\r\n` plus the spaces it was padded with all collapse to one separator, so the forged
    // row cannot line up with the real ones even before the length cap bites.
    expect(sanitizeName('Ada\r\n  18:00  Mallory')).toBe('Ada 18:00 Mallory');
    expect(sanitizeName('A           B')).toBe('A B');
    expect(sanitizeName('\u0000\u001b[31mAda')).toBe('[31mAda');
    // Zero-width and direction-override characters go the same way: both are invisible in a
    // mail client and both can make a name read as something it is not.
    expect(sanitizeName('A​d‮a')).toBe('A d a');
  });

  it('never returns a string with leading or trailing space after capping', () => {
    const name = sanitizeName(`${'n'.repeat(NAME_MAX - 1)}   tail`);
    expect(name).toBe('n'.repeat(NAME_MAX - 1));
    expect(name).toBe(name?.trim());
  });
});

describe('what counts as an email address', () => {
  it('takes an ordinary one, lowercased', () => {
    expect(sanitizeEmail('Ada@Example.COM')).toBe('ada@example.com');
    expect(sanitizeEmail('  ada.lovelace+dsa@example.co.uk ')).toBe(
      'ada.lovelace+dsa@example.co.uk',
    );
  });

  it('refuses things that are not addresses', () => {
    for (const bad of [
      '',
      'ada',
      'ada@',
      '@example.com',
      'ada@example',
      'a@b@c.com',
      'ada example.com',
      null,
      undefined,
      42,
      {},
    ]) {
      expect(sanitizeEmail(bad)).toBeNull();
    }
  });

  it('refuses one longer than the standard allows', () => {
    expect(sanitizeEmail(`${'a'.repeat(EMAIL_MAX)}@example.com`)).toBeNull();
    const just = 'a'.repeat(EMAIL_MAX - '@example.com'.length) + '@example.com';
    expect(sanitizeEmail(just)).toHaveLength(EMAIL_MAX);
  });

  /*
   * Same defect as the name field, and it matters more here: an address is printed into the
   * digest beside the name, so one carrying a newline would write its own row in the mail.
   */
  it('refuses to let an address write its own line in the mail', () => {
    // Stripping the whitespace instead of refusing it would turn this into
    // `ada@example.com18:00mallory` — one word, one `@`, a dotted domain, and therefore a
    // perfectly valid-looking address carrying a forged row of the digest inside it.
    expect(sanitizeEmail('ada@example.com\n  18:00  Mallory')).toBeNull();
    expect(sanitizeEmail('ada@example.com 18:00 Mallory')).toBeNull();
    expect(sanitizeEmail('ada\u200b@example.com')).toBeNull();
    expect(sanitizeEmail('ada@exa\u202emple.com')).toBeNull();
    // An ordinary address padded with spaces is still ordinary.
    expect(sanitizeEmail('  ada@example.com  ')).toBe('ada@example.com');
  });
});

describe('what counts as a country', () => {
  it('takes a two-letter code and nothing else', () => {
    expect(sanitizeCountry('IN')).toBe('IN');
    expect(sanitizeCountry('GB')).toBe('GB');
    for (const bad of ['in', 'USA', 'U', '', '12', null, undefined, 7]) {
      expect(sanitizeCountry(bad)).toBeNull();
    }
  });
});

describe('which day a row belongs to', () => {
  it('groups by UTC date, because the cron fires in UTC', () => {
    expect(dayKey(new Date('2026-12-15T00:00:00Z'))).toBe('2026-12-15');
    expect(dayKey(new Date('2026-12-15T23:59:59Z'))).toBe('2026-12-15');
    expect(dayKey(new Date('2026-12-16T00:00:00Z'))).toBe('2026-12-16');
  });
});

describe('the window a trailing total covers', () => {
  /*
   * These boundary cases used to guard `previousDay`, which the rewritten digest stopped
   * calling — three tests holding a function nothing ran, while the arithmetic that replaced
   * it had none. They moved with the job.
   */
  it('counts both ends, so thirty days ends twenty-nine back', () => {
    expect(windowStart('2026-12-15', 30)).toBe('2026-11-16');
    expect(windowStart('2026-12-15', 1)).toBe('2026-12-15');
    expect(windowStart('2026-12-15', 2)).toBe('2026-12-14');
  });

  it('steps across a month, a year and a leap day', () => {
    expect(windowStart('2026-01-01', 2)).toBe('2025-12-31');
    expect(windowStart('2026-03-01', 2)).toBe('2026-02-28');
    expect(windowStart('2028-03-01', 2)).toBe('2028-02-29');
  });

  it('does not reach past the day it is given on a malformed key', () => {
    // `Date.parse` of a non-date is NaN, and arithmetic on NaN yields an Invalid Date whose
    // `toISOString` throws. Falling back to the day itself makes the window empty rather than
    // making the whole digest run throw on one bad row.
    expect(windowStart('not-a-day', 30)).toBe('not-a-day');
    expect(() => windowStart('', 30)).not.toThrow();
  });
});

describe('the digest', () => {
  it('is not sent at all on a day nobody came', () => {
    // A daily mail that says "nothing happened" is a mail you stop opening, and then you stop
    // opening the ones that say something too.
    expect(buildDigest('2026-12-15', [], trailing, false, HOST)).toBeNull();
  });

  it('counts one person in the singular', () => {
    const d = buildDigest(
      '2026-12-15',
      [arrival('Ada', '2026-12-15T08:14:00Z')],
      trailing,
      false,
      HOST,
    );
    expect(d?.subject).toBe('AlgoGarden · 1 arrival on 15 Dec 2026');
    expect(d?.text).toContain('1 person opened AlgoGarden on 15 Dec 2026.');
  });

  it('lists everybody, in order, with the time and the country', () => {
    const d = buildDigest(
      '2026-12-15',
      [
        arrival('Ada', '2026-12-15T08:14:00Z'),
        arrival('Bob', '2026-12-15T11:02:00Z', 'US'),
        arrival('Grace', '2026-12-15T19:47:00Z', null),
      ],
      trailing,
      false,
      HOST,
    );
    expect(d?.subject).toBe('AlgoGarden · 3 arrivals on 15 Dec 2026');
    expect(d?.text).toContain('08:14  Ada    ada@example.com  IN');
    expect(d?.text).toContain('11:02  Bob    bob@example.com  US');
    // No country known: the row still lines up, it just ends after the address.
    expect(d?.text).toContain('19:47  Grace  grace@example.com');
    expect(d?.text).toContain('47 arrivals in the last 30 days.');
    expect(d?.text.trimEnd().endsWith(HOST)).toBe(true);
  });

  it('says in the mail itself that the names mean nothing', () => {
    // The easiest thing to forget about these numbers, so it is repeated every single day.
    const d = buildDigest(
      '2026-12-15',
      [arrival('Ada', '2026-12-15T08:14:00Z')],
      trailing,
      false,
      HOST,
    );
    expect(d?.text).toContain('Nothing confirms them');
    // And that the list is not a mailing list: nobody on it asked to be mailed.
    expect(d?.text).toContain('no mail');
  });

  it('admits when the day hit the cap instead of under-reporting', () => {
    const d = buildDigest(
      '2026-12-15',
      [arrival('Ada', '2026-12-15T08:14:00Z')],
      trailing,
      true,
      HOST,
    );
    expect(d?.text).toContain(`The day reached the cap of ${String(DAILY_CAP)}`);
    // The overflow is not counted either, and the mail has to say so rather than printing a
    // total that silently contradicts the warning above it.
    expect(d?.text).toContain('were not counted either');
    // "may have been": at exactly the cap nothing need have been refused, and the mail used to
    // assert overflow as fact.
    expect(d?.text).toContain('may have been more arrivals');
    expect(d?.text).not.toContain('were more, and');
  });

  it('hedges every figure a capped day produces, subject included', () => {
    const d = buildDigest(
      '2026-12-15',
      [arrival('Ada', '2026-12-15T08:14:00Z')],
      trailingFloor,
      true,
      HOST,
    );
    // The subject is the line a reader sees without opening anything, and it used to carry an
    // unqualified figure the body then spent four lines contradicting.
    expect(d?.subject).toBe('AlgoGarden · at least 1 arrival on 15 Dec 2026');
    expect(d?.text.split('\n')[0]).toBe('at least 1 person opened AlgoGarden on 15 Dec 2026.');
    expect(d?.text).toContain('at least 47 arrivals in the last 30 days.');
  });

  it('hedges the trailing total for a capped day still inside the window', () => {
    // THE regression this file exists to pin. A capped day keeps its floor in `tally` for
    // thirty days after its own mail has gone, and every later digest sums it. Hedging only
    // the day being reported printed those as fact — 210 where the truth was 510.
    const d = buildDigest(
      '2026-12-15',
      [arrival('Ada', '2026-12-15T08:14:00Z')],
      trailingFloor,
      false,
      HOST,
    );
    expect(d?.subject).toBe('AlgoGarden · 1 arrival on 15 Dec 2026');
    expect(d?.text).not.toContain('the cap');
    expect(d?.text).toContain('at least 47 arrivals in the last 30 days.');
  });

  it('does not mention the cap, or hedge its totals, on an ordinary day', () => {
    const d = buildDigest(
      '2026-12-15',
      [arrival('Ada', '2026-12-15T08:14:00Z')],
      trailing,
      false,
      HOST,
    );
    expect(d?.text).not.toContain('Only the first');
    expect(d?.text).not.toContain('at least');
    expect(d?.text).toContain('47 arrivals in the last 30 days.');
  });

  it('builds a subject from the count and the date, and from nothing a visitor typed', () => {
    // This used to pass a name with a newline in it — after calling `.replace('\n', ' ')` on
    // that name first, so the function never saw the character the test was named for. What
    // actually keeps the subject safe is that no arrival reaches it at all, so that is what is
    // asserted: a name that would wreck a header, present in the body, absent from the subject.
    const nasty = 'Mallory\u0000\u2028Bcc: someone@example.com';
    const d = buildDigest(
      '2026-12-15',
      [{ name: nasty, email: 'm@example.com', country: 'IN', at: '2026-12-15T08:14:00Z' }],
      trailing,
      false,
      HOST,
    );
    expect(d?.subject).toBe('AlgoGarden \u00b7 1 arrival on 15 Dec 2026');
    expect(d?.subject).not.toContain('Mallory');
    expect(d?.subject).not.toMatch(/[\r\n\u2028\u2029]/);
    // And the body did receive it, so the test is looking at a real value, not an empty one.
    expect(d?.text).toContain('Mallory');
  });

  it('lines the names up at the width of the longest', () => {
    const d = buildDigest(
      '2026-12-15',
      [arrival('Jo', '2026-12-15T08:00:00Z'), arrival('Augusta', '2026-12-15T09:00:00Z')],
      trailing,
      false,
      HOST,
    );
    const lines = (d?.text ?? '').split('\n').filter((l) => l.includes('@example.com'));
    expect(lines).toHaveLength(2);
    // The address column, not the `@` inside it: the local parts differ in length, so the two
    // `@` signs land in different places even when the columns line up perfectly.
    expect(lines[0]?.indexOf('jo@example.com')).toBe(lines[1]?.indexOf('augusta@example.com'));
  });
});
