/**
 * What the sign-in screen will accept, defined once.
 *
 * The form checks it so a visitor is told immediately; the Worker checks it again because the
 * form is a convenience and the endpoint is public. Those are two different jobs, which is
 * exactly why they must not be two different definitions — a validator that drifts from its
 * server-side twin is how a field starts accepting things the server then silently drops.
 */

/** Long enough for a name, short enough that it cannot be used as a scratchpad. */
export const NAME_MAX = 32;

/** The longest an address may be, from RFC 5321: 64 for the local part, 255 for the domain. */
export const EMAIL_MAX = 254;

/**
 * Nothing here verifies anything — a visitor types whatever they like, and that is the whole
 * truth about this value. The job is only to keep it small, printable and on one line, so that
 * it cannot smuggle newlines into a plain-text mail or arrive as a megabyte of text.
 *
 * Runs of whitespace collapse to one space: partly because a name does not contain them, and
 * partly because the digest lays its rows out in columns, so a name free to carry twelve spaces
 * is a name free to push the column after it out of line.
 */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const flat = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  if (flat === '') return null;
  return flat.slice(0, NAME_MAX).trim();
}

/**
 * Deliberately permissive about shape and strict about size.
 *
 * Nothing here can tell a real address from a plausible one: there is no confirmation mail and
 * no link to click, so every address that arrives is self-asserted, exactly like the name beside
 * it. What this does is refuse the things that are not addresses at all, and the things too long
 * or too strangely punctuated to print on one line. A stricter pattern would only buy false
 * confidence while turning away valid addresses that happen to look unusual.
 */
export function sanitizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const flat = raw.trim().toLowerCase();
  if (flat.length === 0 || flat.length > EMAIL_MAX) return null;
  /*
   * Rejected, not cleaned. The name field strips these characters out and keeps what is left,
   * which is right for a name — but doing the same here is a hole rather than a tidy-up:
   * `ada@example.com\n  18:00  Mallory` with its whitespace removed becomes
   * `ada@example.com18:00mallory`, which is one word, has one `@` and a dotted domain, and so
   * sails through the pattern below as a valid address. A real address contains no whitespace
   * anywhere inside it, so anything that does is not one.
   */
  if (/[\p{Cc}\p{Cf}\s]/u.test(flat)) return null;
  // One @, something before it, and a dotted domain after it. No more than that.
  if (!/^[^@]+@[^@]+\.[^@.]+$/.test(flat)) return null;
  return flat;
}
