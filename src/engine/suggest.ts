/**
 * "Did you mean" for the search box.
 *
 * A search with no matches is a dead end, and the commonest reason for one is a typo in a name
 * nobody spells right first time — dijkstar, kruskals, boyer more. Rather than an empty panel,
 * the box offers the nearest name it can find and its neighbours in the same topic, which is
 * where the page you wanted almost always is.
 */

/**
 * Levenshtein distance, abandoned once every cell in a row exceeds `limit`.
 *
 * The bound is what makes this affordable: it runs against all 299 names on every keystroke that
 * finds nothing, and almost every name is nowhere near the query, so most of them stop after a
 * row or two rather than filling a full matrix.
 */
export function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let row = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    row[0] = i;
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const substitution = (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      const deletion = (prev[j] ?? 0) + 1;
      const insertion = (row[j - 1] ?? 0) + 1;
      const cell = Math.min(substitution, deletion, insertion);
      row[j] = cell;
      if (cell < best) best = cell;
    }
    if (best > limit) return limit + 1;
    [prev, row] = [row, prev];
  }
  return prev[b.length] ?? limit + 1;
}

/** Lower case, punctuation dropped, runs of space collapsed. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * How alike two names are, from 0 to 1.
 *
 * Three readings, best one wins. The whole name catches a near-miss on a short title; the
 * leading slice of it catches a typo in the first word of a long one, which "dijkstra's
 * algorithm" against "dijkstar" is; and the individual words catch a query that names the
 * second half of a title.
 */
export function similarity(query: string, candidate: string): number {
  const q = normalize(query);
  const c = normalize(candidate);
  if (q === '' || c === '') return 0;
  if (c.startsWith(q)) return 1;
  const score = (target: string): number => {
    const span = Math.max(q.length, target.length);
    const limit = Math.ceil(span * 0.5);
    return 1 - editDistance(q, target, limit) / span;
  };
  let best = score(c);
  best = Math.max(best, score(c.slice(0, q.length)));
  for (const word of c.split(' ')) best = Math.max(best, score(word));
  return best;
}

/** Below this, a name is not a near miss but a different word, and guessing would be noise. */
export const SUGGEST_THRESHOLD = 0.6;

interface Candidate {
  id: string;
  name: string;
  category: string;
}

/**
 * Up to `limit` pages to offer for a query that matched nothing: the closest name by spelling,
 * then its neighbours under the same topic. Empty when nothing is close enough — an honest dead
 * end beats three unrelated names presented as though they were what you meant.
 */
export function suggestFor<T extends Candidate>(
  query: string,
  candidates: readonly T[],
  limit = 3,
): T[] {
  const q = normalize(query);
  if (q === '') return [];
  let best: T | undefined;
  let bestScore = SUGGEST_THRESHOLD;
  for (const candidate of candidates) {
    const score = similarity(q, candidate.name);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  if (!best) return [];
  const nearest = best;
  const siblings = candidates.filter((c) => c.category === nearest.category && c.id !== nearest.id);
  return [nearest, ...siblings].slice(0, limit);
}
