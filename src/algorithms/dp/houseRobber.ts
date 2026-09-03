import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { generateValues, tableTracer, valuesSchema, type ValuesInput } from './input';

const source = `function rob(houses: number[]): number {
  const best: number[] = [];
  for (let i = 0; i < houses.length; i++) {
    const skip = i > 0 ? best[i - 1] : 0;
    const take = houses[i] + (i > 1 ? best[i - 2] : 0);
    best[i] = Math.max(skip, take);
  }
  return best[houses.length - 1];
}
`;

export const houseRobber = defineAlgorithm({
  id: 'house-robber',
  name: 'House robber',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['bottom-up', '1d-table', 'take-or-skip', 'reconstruction'],
  source: { ts: source },
  inputSchema: valuesSchema({ min: 1, max: 14, default: 8 }, [1, 30], 'Houses'),
  generateInput: (seed) => generateValues(seed, 8, [1, 30]),
  run(input: ValuesInput) {
    const houses = input.values;
    const n = houses.length;
    const t = tableTracer(
      ['house', 'best'],
      [houses.slice(), Array.from({ length: n }, () => null)],
    );
    const best: number[] = [];
    const took: boolean[] = [];
    t.line(2).say('best[i] is the most money from the first i + 1 houses.').note('init');
    for (let i = 0; i < n; i++) {
      const skip = i > 0 ? (best[i - 1] ?? 0) : 0;
      const take = (houses[i] ?? 0) + (i > 1 ? (best[i - 2] ?? 0) : 0);
      t.line(4)
        .say(
          `House ${i} holds ${houses[i] ?? 0}. Skip it: ${i > 0 ? `keep best[${i - 1}] = ${skip}` : 'nothing before it, so 0'}.`,
        )
        .pointer('i', [1, i]);
      if (i > 0) t.dependency([1, i], [[1, i - 1]]);
      t.line(5).say(
        i > 1
          ? `Take it: ${houses[i] ?? 0} + best[${i - 2}] = ${houses[i] ?? 0} + ${best[i - 2] ?? 0} = ${take}.`
          : `Take it: ${houses[i] ?? 0}, with no house two back to add.`,
      );
      t.dependency(
        [1, i],
        i > 1
          ? [
              [0, i],
              [1, i - 2],
            ]
          : [[0, i]],
      );
      best[i] = Math.max(skip, take);
      took[i] = take > skip;
      t.line(6)
        .say(
          `best[${i}] = max(${skip}, ${take}) = ${best[i] ?? 0}${take > skip ? ' (take)' : ' (skip)'}.`,
        )
        .setCell(1, i, best[i] ?? 0);
      t.highlightCell(
        Array.from({ length: i + 1 }, (_, k) => [1, k]),
        'sorted',
      );
    }
    t.pointer('i', null);
    const chosen: CellRef[] = [];
    for (let i = n - 1; i >= 0;) {
      if (took[i]) {
        chosen.unshift([0, i]);
        i -= 2;
      } else i -= 1;
    }
    t.line(8)
      .say(
        `Best haul: ${best[n - 1] ?? 0}. Walking back from the end, the houses taken were ${chosen
          .map(([, c]) => c)
          .join(', ')}.`,
      )
      .highlightCell([[1, n - 1]], 'found');
    t.pathCell(chosen);
    t.auxiliary('result', 'map', { total: best[n - 1] ?? 0, houses: chosen.map(([, c]) => c) });
    return t.finish();
  },
});
