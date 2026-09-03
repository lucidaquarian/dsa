import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { generateValues, tableTracer, valuesSchema, type ValuesInput } from './input';

const source = `function lis(a: number[]): number {
  const len = new Array(a.length).fill(1);
  for (let i = 1; i < a.length; i++) {
    for (let j = 0; j < i; j++) {
      if (a[j] < a[i] && len[j] + 1 > len[i]) len[i] = len[j] + 1;
    }
  }
  return Math.max(...len);
}
`;

export const lisQuadratic = defineAlgorithm({
  id: 'lis-quadratic',
  name: 'Longest increasing subsequence: O(n²)',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' }, space: 'O(n)' },
  tags: ['bottom-up', '1d-table', 'subsequence', 'reconstruction'],
  source: { ts: source },
  inputSchema: valuesSchema({ min: 1, max: 12, default: 9 }, [1, 30]),
  generateInput: (seed) => generateValues(seed, 9, [1, 30]),
  run(input: ValuesInput) {
    const a = input.values;
    const n = a.length;
    const t = tableTracer(['value', 'len'], [a.slice(), Array.from({ length: n }, () => 1)]);
    const len: number[] = Array.from({ length: n }, () => 1);
    const prev: number[] = Array.from({ length: n }, () => -1);
    t.line(2).say('Every element alone is an increasing subsequence of length 1.').note('init');
    for (let i = 1; i < n; i++) {
      t.line(3).say(`Extend the best subsequence ending at index ${i} (value ${a[i] ?? 0}).`);
      t.pointer('i', [0, i]);
      for (let j = 0; j < i; j++) {
        const aj = a[j] ?? 0;
        const ai = a[i] ?? 0;
        t.pointer('j', [0, j]);
        if (aj < ai && (len[j] ?? 1) + 1 > (len[i] ?? 1)) {
          len[i] = (len[j] ?? 1) + 1;
          prev[i] = j;
          t.highlightCell([], 'compare');
          t.line(5)
            .say(`${aj} < ${ai} and len[${j}] + 1 = ${len[i]} is longer: len[${i}] = ${len[i]}.`)
            .dependency([1, i], [[1, j]]);
          t.setCell(1, i, (len[j] ?? 1) + 1);
        } else {
          t.line(5)
            .say(
              aj < ai
                ? `${aj} < ${ai} but len[${j}] + 1 = ${(len[j] ?? 1) + 1} is not longer than ${len[i] ?? 1}.`
                : `${aj} ≥ ${ai}: cannot come before ${ai}.`,
            )
            .highlightCell([[0, j]], 'compare');
        }
      }
      t.highlightCell([], 'compare');
      t.highlightCell(
        Array.from({ length: i + 1 }, (_, k) => [1, k]),
        'sorted',
      );
    }
    t.pointer('i', null);
    t.pointer('j', null);
    let end = 0;
    for (let i = 1; i < n; i++) if ((len[i] ?? 1) > (len[end] ?? 1)) end = i;
    const chain: CellRef[] = [];
    for (let i = end; i >= 0; i = prev[i] ?? -1) chain.unshift([0, i]);
    t.line(8)
      .say(
        `Longest length ${len[end] ?? 1}, ending at index ${end}. Following prev links back: ${chain
          .map(([, c]) => a[c] ?? 0)
          .join(' < ')}.`,
      )
      .highlightCell([[1, end]], 'found');
    t.pathCell(chain);
    t.auxiliary('result', 'map', {
      length: len[end] ?? 1,
      subsequence: chain.map(([, c]) => a[c] ?? 0),
    });
    return t.finish();
  },
});
