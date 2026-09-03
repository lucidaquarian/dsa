import { defineAlgorithm } from '@/engine/registry';
import { generateValues, tableTracer, valuesSchema, type ValuesInput } from './input';

const source = `function lis(a: number[]): number {
  const tails: number[] = [];
  for (const x of a) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < x) lo = mid + 1; else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
}
`;

export const lisPatience = defineAlgorithm({
  id: 'lis-patience',
  name: 'Longest increasing subsequence: O(n log n)',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['patience-sorting', 'binary-search', 'tails-array', 'subsequence'],
  source: { ts: source },
  inputSchema: valuesSchema({ min: 1, max: 14, default: 10 }, [1, 30]),
  generateInput: (seed) => generateValues(seed, 10, [1, 30]),
  run(input: ValuesInput) {
    const a = input.values;
    const n = a.length;
    const t = tableTracer(['value', 'tails'], [a.slice(), Array.from({ length: n }, () => null)]);
    const tails: number[] = [];
    t.line(2)
      .say('tails[k] is the smallest value that can end an increasing subsequence of length k + 1.')
      .note('init');
    a.forEach((x, idx) => {
      t.line(3).say(`Place ${x}.`).pointer('x', [0, idx]);
      let lo = 0;
      let hi = tails.length;
      t.line(4).say(`Binary search tails[0..${hi}) for the first value ≥ ${x}.`);
      t.pointer('lo', hi > 0 ? [1, lo] : null);
      t.pointer('hi', hi > 0 ? [1, Math.min(hi, n - 1)] : null);
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        const tm = tails[mid] ?? 0;
        t.pointer('mid', [1, mid]);
        if (tm < x) {
          lo = mid + 1;
          t.line(7)
            .say(`tails[${mid}] = ${tm} < ${x}: look right, lo = ${lo}.`)
            .highlightCell([[1, mid]], 'compare');
        } else {
          hi = mid;
          t.line(7)
            .say(`tails[${mid}] = ${tm} ≥ ${x}: look left, hi = ${hi}.`)
            .highlightCell([[1, mid]], 'compare');
        }
        t.pointer('lo', lo < tails.length ? [1, lo] : null);
        t.pointer('hi', hi < tails.length ? [1, hi] : null);
      }
      t.pointer('mid', null);
      t.highlightCell([], 'compare');
      const extends_ = lo === tails.length;
      tails[lo] = x;
      t.line(9)
        .say(
          extends_
            ? `${x} is larger than every tail: start a new pile, length ${tails.length}.`
            : `${x} replaces tails[${lo}]: a subsequence of length ${lo + 1} can now end lower.`,
        )
        .setCell(1, lo, x);
      t.highlightCell([[1, lo]], extends_ ? 'found' : 'swap');
      t.highlightCell(
        Array.from({ length: tails.length }, (_, k) => [1, k]),
        'sorted',
      );
      t.pointer('lo', null);
      t.pointer('hi', null);
    });
    t.pointer('x', null);
    t.highlightCell([], 'swap');
    t.line(11)
      .say(
        `${tails.length} piles, so the longest increasing subsequence has length ${tails.length}. The tails row is not itself a subsequence.`,
      )
      .highlightCell(
        Array.from({ length: tails.length }, (_, k) => [1, k]),
        'found',
      );
    t.auxiliary('result', 'map', { length: tails.length });
    return t.finish();
  },
});
