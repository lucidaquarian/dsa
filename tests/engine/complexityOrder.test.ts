import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';

/**
 * A best case cannot be worse than an average, and an average cannot be worse than a worst.
 *
 * The three strings in `complexity.time` are shown to the reader as fact, side by side, and
 * nothing checked that they could all three be true at once. `fibonacci-recursive` read best
 * O(2ⁿ), average O(φⁿ), worst O(2ⁿ) — an average that beats the best, which cannot happen. The
 * page's own call count is fixed by n, so all three were the same case all along.
 *
 * Only the forms below are ordered. A page whose cases are written in V and E, or in two
 * variables, or as prose the repo allows deliberately ("unbounded", "O(m) bits"), is skipped
 * rather than guessed at — and the count of pages actually compared is asserted, so the sweep
 * cannot quietly stop comparing anything.
 */
const RANK = new Map<string, number>([
  ['O(1)', 0],
  ['O(α(n))', 0.5],
  ['O(1 + α)', 0.6],
  ['O(1/(1−α))', 0.7],
  ['O(log log n)', 1],
  ['O(log n)', 2],
  ['O(log n + k)', 2.2],
  ['O(log² n)', 2.5],
  ['O(log² n + k)', 2.6],
  ['O(√n)', 3],
  ['O(√n + k)', 3.1],
  ['O(n)', 4],
  ['O(n + k)', 4.1],
  ['O(n + b)', 4.2],
  ['O(n log log n)', 4.5],
  ['O(n log n)', 5],
  ['O((n + k) log n)', 5.1],
  ['O(n log² n)', 5.5],
  ['O(n^1.25)', 5.7],
  ['O(n^1.585)', 5.8],
  ['O(n²)', 6],
  ['O((n + k)²)', 6.05],
  ['O(n²·L)', 6.1],
  ['O(n^2.807)', 6.5],
  ['O(n³)', 7],
  ['O(φⁿ)', 7.9],
  ['O(2^n)', 8],
  ['O(2ⁿ)', 8],
  ['O(n·2^n)', 8.2],
  ['O(2ⁿ·n²)', 8.3],
  ['O(n!)', 9],
  ['O(n · n!)', 9.1],
  ['unbounded', 10],
]);

describe('the three cases a page quotes can all be true at once', () => {
  it('never claims a best case worse than its average, or an average worse than its worst', () => {
    const broken: string[] = [];
    let compared = 0;
    for (const meta of registry.all) {
      const { best, average, worst } = meta.complexity.time;
      const ranks = [best, average, worst].map((s) => RANK.get(s));
      if (ranks.some((r) => r === undefined)) continue;
      compared++;
      const [b, a, w] = ranks as [number, number, number];
      if (b > a || a > w) {
        broken.push(`${meta.id}: best ${best}, average ${average}, worst ${worst}`);
      }
    }
    expect(broken.sort()).toEqual([]);
    // 181 of the 299 pages write all three cases in one variable. If this falls, the sweep is
    // checking fewer pages than it reads as checking — most likely because a form was renamed.
    expect(compared).toBeGreaterThanOrEqual(175);
  });

  it('writes every case in a form this check knows, or in one it deliberately allows', () => {
    // The skipped forms are not a licence to write anything: they are V/E bounds, bounds in a
    // second parameter, and the handful the repo keeps as prose. Anything else is a typo.
    const KNOWN = /^O\(|^unbounded$/;
    const odd: string[] = [];
    for (const meta of registry.all) {
      const { best, average, worst } = meta.complexity.time;
      for (const [label, value] of [
        ['best', best],
        ['average', average],
        ['worst', worst],
        ['space', meta.complexity.space],
      ] as const) {
        if (!KNOWN.test(value)) odd.push(`${meta.id} ${label}: ${value}`);
      }
    }
    expect(odd.sort()).toEqual([]);
  });
});
