import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import {
  charLabels,
  cleanNote,
  cleanString,
  twoStringSchema,
  type TwoStringInput,
} from './input2d';
import { generateSharedBlockPair } from './stringDpInput';

const source = `function longestCommonSubstring(a: string, b: string): string {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  let best = 0, endI = 0, endJ = 0;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] !== b[j - 1]) dp[i][j] = 0;
      else {
        dp[i][j] = dp[i - 1][j - 1] + 1;
        if (dp[i][j] > best) { best = dp[i][j]; endI = i; endJ = j; }
      }
    }
  }
  return a.slice(endI - best, endI);
}
`;

export const longestCommonSubstring = defineAlgorithm({
  id: 'longest-common-substring',
  name: 'Longest common substring',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(m·n)', average: 'O(m·n)', worst: 'O(m·n)' }, space: 'O(m·n)' },
  tags: ['bottom-up', '2d-table', 'strings', 'reconstruction'],
  source: { ts: source },
  inputSchema: twoStringSchema('banana', 'bandana'),
  generateInput: (seed) => generateSharedBlockPair(seed),
  run(input: TwoStringInput) {
    const a = Array.from(cleanString(input.a));
    const b = Array.from(cleanString(input.b));
    const m = a.length;
    const n = b.length;
    const t = GridTracer.fromCells(
      Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => null)),
      { rowLabels: charLabels(a.join('')), colLabels: charLabels(b.join('')) },
    );
    const dp: number[][] = Array.from({ length: m + 1 }, () =>
      Array.from({ length: n + 1 }, () => 0),
    );
    t.line(2).say(
      `Here dp[i][j] is not a running best: it counts how far a common run stretches backwards ` +
        `from a[i - 1] and b[j - 1]. An empty prefix ends no run, so the border is 0.` +
        `${cleanNote('String a', input.a, a.join(''))}${cleanNote('String b', input.b, b.join(''))}`,
    );
    for (let i = 0; i <= m; i++) t.setCell(i, 0, 0);
    for (let j = 0; j <= n; j++) t.setCell(0, j, 0);
    const done: CellRef[] = [];
    for (let i = 0; i <= m; i++) done.push([i, 0]);
    for (let j = 1; j <= n; j++) done.push([0, j]);
    t.highlightCell(done, 'sorted');

    let best = 0;
    let endI = 0;
    let endJ = 0;
    t.line(3)
      .say('No run has been seen yet, so the best length and its end position start at 0.')
      .auxiliary('result', 'map', { substring: '', length: 0 });
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const ca = a[i - 1] ?? '';
        const cb = b[j - 1] ?? '';
        t.pointer('i', [i, 0]);
        t.pointer('j', [0, j]);
        let value: number;
        if (ca === cb) {
          const diagonal = dp[i - 1]?.[j - 1] ?? 0;
          value = diagonal + 1;
          t.line(8)
            .say(
              `"${ca}" = "${cb}": the run through the diagonal was ${diagonal} long, so this cell extends it to ${value}.`,
            )
            .dependency([i, j], [[i - 1, j - 1]]);
        } else {
          value = 0;
          t.line(6).say(
            `"${ca}" ≠ "${cb}": a substring has to be contiguous, so the run breaks and this cell resets to 0. ` +
              `The longest common subsequence would carry its running best across a mismatch; this table throws it away.`,
          );
        }
        const row = dp[i];
        if (row) row[j] = value;
        t.setCell(i, j, value);
        done.push([i, j]);
        t.highlightCell(done, 'sorted');
        if (value > best) {
          best = value;
          endI = i;
          endJ = j;
          const run: CellRef[] = Array.from(
            { length: best },
            (_, k) => [i - k, j - k] as CellRef,
          ).reverse();
          t.line(9)
            .say(
              `That beats the record: the best run is now ${plural(best, 'character')} long, ending at a[${i - 1}].`,
            )
            .highlightCell(run, 'found');
          t.auxiliary('result', 'map', {
            substring: a.slice(i - best, i).join(''),
            length: best,
          });
        }
      }
    }
    t.pointer('i', null);
    t.pointer('j', null);

    const answer = a.slice(endI - best, endI).join('');
    if (best === 0) {
      t.line(13)
        .say(
          `Every cell is 0: the two strings share no character at all, so the longest common substring is empty.`,
        )
        .auxiliary('result', 'map', { substring: '', length: 0 });
      return t.finish();
    }
    t.line(13)
      .say(
        `The largest cell is dp[${endI}][${endJ}] = ${best}. The answer ends there, so walk back down the diagonal.`,
      )
      .pointer('end', [endI, endJ]);
    const path: CellRef[] = [];
    const chars: string[] = [];
    let i = endI;
    let j = endJ;
    while (i > 0 && j > 0 && (dp[i]?.[j] ?? 0) > 0) {
      path.unshift([i, j]);
      chars.unshift(a[i - 1] ?? '');
      t.line(13)
        .say(`"${a[i - 1] ?? ''}" belongs to the run; the substring so far is "${chars.join('')}".`)
        .pathCell(path);
      i--;
      j--;
    }
    t.pointer('end', null);
    t.line(13)
      .say(
        `Longest common substring: "${answer}" (${plural(answer.length, 'character')}). ` +
          `The longest common subsequence of the same pair is never shorter, because it is allowed to skip.`,
      )
      .auxiliary('result', 'map', { substring: answer, length: answer.length });
    return t.finish();
  },
});
