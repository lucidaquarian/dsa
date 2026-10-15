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
      t.pointer('lo', [1, lo]);
      t.pointer('hi', [1, hi]);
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
        t.pointer('lo', [1, lo]);
        t.pointer('hi', [1, hi]);
      }
      t.pointer('mid', null);
      t.highlightCell([], 'compare');
      const extends_ = lo === tails.length;
      // The search is a lower bound, so on exit tails[lo] >= x: either lo is past the end, or the
      // value already sitting there is x and the write changes nothing, or it is strictly larger
      // and the row really does improve. Read it before the write or the three cannot be told
      // apart, and the middle one was being narrated as the last.
      const previous = tails[lo];
      tails[lo] = x;
      t.line(9)
        .say(
          extends_
            ? `${x} is larger than every tail: start a new pile, length ${tails.length}.`
            : previous === x
              ? `tails[${lo}] is already ${x}: the row does not change, since a subsequence of length ${lo + 1} already ends at ${x}.`
              : `${x} replaces tails[${lo}] = ${String(previous)}: a subsequence of length ${lo + 1} can now end lower.`,
        )
        .setCell(1, lo, x);
      // Amber is the colour a displacement gets, and a write that put back the value already
      // there displaced nothing: it is left out of the group rather than recoloured, because the
      // group is per style and the amber the last real displacement left behind would otherwise
      // still be the style the renderer resolves for this cell. The tails prefix, painted below,
      // then gives it back the colour it already had.
      t.highlightCell(previous === x ? [] : [[1, lo]], extends_ ? 'found' : 'swap');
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
        `${tails.length} pile${tails.length === 1 ? '' : 's'}, so the longest increasing subsequence has length ${tails.length}. The tails row is not itself a subsequence.`,
      )
      .highlightCell(
        Array.from({ length: tails.length }, (_, k) => [1, k]),
        'found',
      );
    t.auxiliary('result', 'map', { length: tails.length });
    return t.finish();
  },
});
