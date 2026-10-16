import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSmallValueInput, smallValueSchema } from './distribution';
import type { SortInput } from './types';

const MAX = 9;

const source = `function countingSort(a: number[]): number[] {
  const lo = Math.min(...a), hi = Math.max(...a);
  const count = new Array(hi - lo + 1).fill(0);
  for (const v of a) count[v - lo]++;         // how many of each value
  for (let i = 1; i < count.length; i++)
    count[i] += count[i - 1];                 // how many at or below each value
  const out = new Array(a.length);
  for (let i = a.length - 1; i >= 0; i--) {   // backwards, to stay stable
    count[a[i] - lo]--;
    out[count[a[i] - lo]] = a[i];             // the count is the position
  }
  return out;
}
`;

export const countingSort = defineAlgorithm({
  id: 'counting-sort',
  name: 'Counting sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n + k)', average: 'O(n + k)', worst: 'O(n + k)' },
    space: 'O(n + k)',
  },
  tags: ['non-comparison', 'stable', 'counting', 'linear'],
  source: { ts: source },
  inputSchema: smallValueSchema(MAX),
  generateInput: (seed) => generateSmallValueInput(seed, MAX),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    if (n === 0) {
      t.line(2).say('Nothing to sort.').note('empty');
      t.auxiliary('counts', 'map', { values: 0 });
      return t.finish();
    }

    const values = t.values();
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const k = hi - lo + 1;
    const count = Array.from({ length: k }, () => 0);
    // the counting array is indexed from the smallest value, not from zero, so negative and
    // narrow-but-distant ranges cost only as many counters as the range is wide
    const slot = (v: number): number => v - lo;

    t.line(2)
      .say(
        `No two values are ever compared here. Every comparison sort needs at least n log n ` +
          `comparisons, and this needs none — because the values are whole numbers in a known ` +
          `range, they can be used as addresses instead. These run from ${String(lo)} to ` +
          `${String(hi)}, so ${String(k)} counters cover them.`,
      )
      .aux([...count]);

    for (let i = 0; i < n; i++) {
      const v = values[i] ?? 0;
      count[slot(v)] = (count[slot(v)] ?? 0) + 1;
      t.line(4)
        .say(
          `Tally ${String(v)}: there ${count[slot(v)] === 1 ? 'is' : 'are'} now ` +
            `${String(count[slot(v)])}.`,
        )
        .highlight([i], 'compare');
      t.aux([...count]);
    }

    // Three stages, and the axis names the two it can: tallying is the stretch the axis's own
    // left end already is, so only the turns into the running totals and the placing are ticks.
    t.line(6)
      .say(
        'Now add each tally to the one before it. Each entry becomes the number of values at ' +
          'or below it, which is one place past where the last of those values belongs — so ' +
          'the placing loop steps a counter down before it writes.',
      )
      .phase('totals');
    t.line(6).highlight([], 'compare');
    for (let i = 1; i < k; i++) {
      count[i] = (count[i] ?? 0) + (count[i - 1] ?? 0);
      t.line(6).say(`Running total up to ${String(lo + i)}: ${String(count[i])}.`);
      t.aux([...count]);
    }

    const out = Array.from({ length: n }, () => 0);
    t.line(8)
      .say(
        'Place each value using its count. Working backwards is what keeps this stable: the ' +
          'last equal value goes to the last free slot, so equal values keep their original ' +
          'order.',
      )
      // Emitted, not merely armed: the placing loop arms its own step before anything has been
      // emitted, so the sentence explaining why it runs backwards was never read.
      .phase('place');
    for (let i = n - 1; i >= 0; i--) {
      const v = values[i] ?? 0;
      count[slot(v)] = (count[slot(v)] ?? 0) - 1;
      const at = count[slot(v)] ?? 0;
      out[at] = v;
      t.line(10)
        .say(`${String(v)} belongs at index ${String(at)}.`)
        .highlight([i], 'compare');
      t.aux([...count]);
    }

    for (let i = 0; i < n; i++) t.set(i, out[i] ?? 0);
    t.line(12)
      .say(
        `Sorted in ${String(n)} tallies, ${String(Math.max(0, k - 1))} additions and ` +
          `${String(n)} placements — O(n + k) with no comparisons at all. The catch is k: ` +
          `${String(k)} counters is nothing here, but the same code on values spread across a ` +
          'million would need a million counters to sort a handful of numbers.',
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    t.highlight([], 'compare');
    t.auxiliary('counts', 'map', {
      values: n,
      'smallest value': lo,
      'largest value': hi,
      'counters needed': k,
    });
    return t.finish();
  },
});
