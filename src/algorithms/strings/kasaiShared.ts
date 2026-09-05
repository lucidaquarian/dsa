/** One measured pair, in the order Kasai's walk reaches them. */
export interface KasaiStep {
  /** The suffix being walked, in text order. */
  start: number;
  /** Its position in sorted order, or -1 when it is last and has no neighbour below. */
  rank: number;
  /** The suffix below it in sorted order, or -1 when there is none. */
  next: number;
  /** How much overlap was carried in from the previous suffix. */
  carried: number;
  /** How much the two share. */
  lcp: number;
}

/**
 * Kasai's LCP array. `lcp[r]` is how much the suffix at rank r shares with the one at rank r + 1;
 * the last entry is 0 because nothing follows it.
 *
 * The steps come back with the array so the page that draws this can narrate the same walk rather
 * than run a second copy of it — two copies drift, and only one of them would be under test.
 */
export function kasaiLcpArray(
  text: readonly string[],
  sa: readonly number[],
): { lcp: number[]; steps: KasaiStep[]; comparisons: number } {
  const n = sa.length;
  const rank = Array.from({ length: n }, () => 0);
  for (let r = 0; r < n; r++) rank[sa[r] ?? 0] = r;
  const lcp = Array.from({ length: n }, () => 0);
  const steps: KasaiStep[] = [];
  let k = 0;
  let comparisons = 0;
  for (let i = 0; i < n; i++) {
    const r = rank[i] ?? 0;
    if (r === n - 1) {
      steps.push({ start: i, rank: r, next: -1, carried: k, lcp: 0 });
      k = 0;
      continue;
    }
    const j = sa[r + 1] ?? 0;
    const carried = k;
    while (i + k < n && j + k < n && text[i + k] === text[j + k]) {
      comparisons++;
      k++;
    }
    comparisons++;
    lcp[r] = k;
    steps.push({ start: i, rank: r, next: j, carried, lcp: k });
    // Moving to the next suffix drops the first character of both, so the shared prefix can lose
    // at most one. That bound is what makes the whole walk linear.
    if (k > 0) k--;
  }
  return { lcp, steps, comparisons };
}
