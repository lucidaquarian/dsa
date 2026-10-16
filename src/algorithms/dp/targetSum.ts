import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { indexLabels } from './input';
import { generateTargetSum, targetSumSchema, type TargetSumInput } from './subsetInput';

const source = `function targetSum(values: number[], target: number): number {
  const total = values.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > total || (total + target) % 2 !== 0) return 0;
  const positive = (total + target) / 2;
  const dp = table(values.length + 1, positive + 1);
  dp[0][0] = 1;
  for (let i = 1; i <= values.length; i++) {
    for (let s = 0; s <= positive; s++) {
      const v = values[i - 1];
      dp[i][s] = dp[i - 1][s] + (v <= s ? dp[i - 1][s - v] : 0);
    }
  }
  return dp[values.length][positive];
}
`;

export const targetSum = defineAlgorithm({
  id: 'target-sum',
  name: 'Target sum by signs',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·S)', average: 'O(n·S)', worst: 'O(n·S)' },
    space: 'O(n·S)',
  },
  tags: ['bottom-up', 'reduction', 'counting', 'subset-sum'],
  source: { ts: source },
  inputSchema: targetSumSchema,
  generateInput: generateTargetSum,
  run(input: TargetSumInput) {
    const values = input.values;
    const target = input.target;
    const n = values.length;
    const total = values.reduce((a, b) => a + b, 0);
    const signed = values.map((v) => `±${v}`).join(' ');
    // A bare hyphen-minus reads as a stray dash mid-sentence, and "(26 + -2)" reads as a typo.
    const show = (v: number): string => (v < 0 ? `−${-v}` : String(v));
    const plus = (v: number): string => (v < 0 ? `− ${-v}` : `+ ${v}`);

    // The reduction is the lesson, so the arithmetic that rules a target out happens on screen
    // before any table exists. Both rejections are one sentence and no work at all.
    if (Math.abs(target) > total || (total + target) % 2 !== 0) {
      const t = GridTracer.fromCells([values.map((v) => v)], {
        rowLabels: ['vals'],
        colLabels: indexLabels(n),
      });
      const why =
        Math.abs(target) > total
          ? `every sign choice lands between −${total} and ${total}, and ${show(target)} is outside that range`
          : `flipping one value from + to − moves the running sum by twice that value, so the sum keeps the parity of ${total}; ${total} and ${show(target)} disagree`;
      t.line(3)
        .say(
          `The values add to ${total} and the target is ${show(target)}. No table is needed: ${why}. The answer is 0.`,
        )
        .highlightCell(
          values.map((_, i): CellRef => [0, i]),
          'error',
        );
      t.auxiliary('result', 'map', { total, target, ways: 0, 'cells filled': 0 });
      return t.finish();
    }

    const positive = (total + target) / 2;
    const t = GridTracer.fromCells(
      Array.from({ length: n + 1 }, () => Array.from({ length: positive + 1 }, () => null)),
      {
        rowLabels: ['none', ...values.map((v) => `+${v}`)],
        colLabels: indexLabels(positive + 1),
      },
    );
    const dp: number[][] = Array.from({ length: n + 1 }, () =>
      Array.from({ length: positive + 1 }, () => 0),
    );

    t.line(4)
      .say(
        `Signing ${signed} to reach ${show(target)} is the same question in disguise. Call P the values given a plus. The minus group is then ${total} − P, so P − (${total} − P) = ${show(target)}, which gives P = (${total} ${plus(target)}) / 2 = ${positive}. Counting sign choices has become counting subsets that add to ${positive}.`,
      )
      .note('reduction');

    const firstRow = dp[0];
    if (firstRow) firstRow[0] = 1;
    t.setCell(0, 0, 1);
    for (let s = 1; s <= positive; s++) t.setCell(0, s, 0);
    const done: CellRef[] = Array.from({ length: positive + 1 }, (_, s): CellRef => [0, s]);
    t.line(6)
      .say(
        'With none of the values in hand there is exactly one subset making 0 — the empty one — and no subset making anything else.',
      )
      .highlightCell(done, 'visited');

    let filled = 0;
    for (let i = 1; i <= n; i++) {
      const v = values[i - 1] ?? 0;
      t.line(7)
        .say(
          `Bring in ${v}. Every sum in this row counts the subsets of the first ${plural(i, 'value')} that reach it, either by ignoring ${v} or by adding it to a subset ${v} smaller.`,
        )
        // The phases are the rows: each one brings one more value within reach. Named by how
        // many values are in play rather than by the value itself, which reads less like a
        // place than the rest of the catalogue's labels do and is still the right choice: the
        // grid's own row labels are `+5`, `+7`, `+5`, and a repeated value would print the same
        // tick twice over, which the axis collapses into one — losing a row off the axis.
        .phase(`first ${i}`);
      t.pointer('value', [i, 0]);
      for (let s = 0; s <= positive; s++) {
        const without = dp[i - 1]?.[s] ?? 0;
        const withIt = v <= s ? (dp[i - 1]?.[s - v] ?? 0) : 0;
        const sources: CellRef[] =
          v <= s
            ? [
                [i - 1, s],
                [i - 1, s - v],
              ]
            : [[i - 1, s]];
        t.line(10)
          .say(
            v <= s
              ? `Sum ${s}: ${without} without ${v}, plus ${withIt} that end with it, from sum ${s - v}. That is ${without + withIt}.`
              : `Sum ${s}: ${v} is larger than ${s}, so it cannot be part of any subset here. The count stays ${without}.`,
          )
          .dependency([i, s], sources);
        const row = dp[i];
        if (row) row[s] = without + withIt;
        t.setCell(i, s, without + withIt);
        filled++;
      }
      t.pointer('value', null);
      for (let s = 0; s <= positive; s++) done.push([i, s]);
      t.highlightCell(done, 'visited');
    }

    const ways = dp[n]?.[positive] ?? 0;
    t.line(13)
      .say(
        ways === 0
          ? `No subset adds to ${positive}, so ${show(target)} cannot be signed for at all, even though the parity and range checks let it through.`
          : `${plural(ways, 'subset')} ${ways === 1 ? 'adds' : 'add'} to ${positive}. Each one is a choice of which values get a plus, so there are exactly that many ways to sign ${signed} to make ${show(target)}.`,
      )
      .highlightCell([[n, positive]], ways === 0 ? 'error' : 'found');
    t.auxiliary('result', 'map', {
      total,
      target,
      'plus group': positive,
      ways,
      'cells filled': filled,
    });
    return t.finish();
  },
});
