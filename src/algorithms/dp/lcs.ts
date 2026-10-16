import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import {
  charLabels,
  cleanNote,
  cleanString,
  generateTwoStrings,
  twoStringSchema,
  type TwoStringInput,
} from './input2d';

const source = `function lcs(a: string, b: string): string {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1;
      else dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  let i = a.length, j = b.length, out = '';
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) { out = a[i - 1] + out; i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return out;
}
`;

export const lcs = defineAlgorithm({
  id: 'longest-common-subsequence',
  name: 'Longest common subsequence',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(m·n)', average: 'O(m·n)', worst: 'O(m·n)' }, space: 'O(m·n)' },
  tags: ['bottom-up', '2d-table', 'strings', 'reconstruction'],
  source: { ts: source },
  inputSchema: twoStringSchema('ABCBDAB', 'BDCABA'),
  generateInput: (seed) => generateTwoStrings(seed),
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
      `An empty prefix shares nothing with anything: the first row and column are 0.${cleanNote('String a', input.a, a.join(''))}${cleanNote('String b', input.b, b.join(''))}`,
    );
    for (let i = 0; i <= m; i++) t.setCell(i, 0, 0);
    for (let j = 0; j <= n; j++) t.setCell(0, j, 0);
    const done: CellRef[] = [];
    for (let i = 0; i <= m; i++) done.push([i, 0]);
    for (let j = 1; j <= n; j++) done.push([0, j]);
    t.highlightCell(done, 'sorted');
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const ca = a[i - 1] ?? '';
        const cb = b[j - 1] ?? '';
        t.pointer('i', [i, 0]);
        t.pointer('j', [0, j]);
        let value: number;
        let sources: CellRef[];
        if (ca === cb) {
          value = (dp[i - 1]?.[j - 1] ?? 0) + 1;
          sources = [[i - 1, j - 1]];
          t.line(5).say(
            `${ca} = ${cb}: extend the diagonal, dp[${i - 1}][${j - 1}] + 1 = ${value}.`,
          );
        } else {
          const up = dp[i - 1]?.[j] ?? 0;
          const left = dp[i]?.[j - 1] ?? 0;
          value = Math.max(up, left);
          sources = [
            [i - 1, j],
            [i, j - 1],
          ];
          t.line(6).say(
            `${ca} ≠ ${cb}: take the better of above (${up}) and left (${left}) = ${value}.`,
          );
        }
        // Two phases: the table is filled, then walked back to read the answer out of it.
        // Only 'walk back' marks the turn between them, and a single tick is no axis at all,
        // so the fill is labelled too — at its first interior cell, 6% of the track at the
        // widest input the schema allows. That is close to what the axis's left end already
        // says, and it is chosen anyway: 'fill table … walk back' names the shape of the page
        // and holds on every seed, which a tick on the turn alone cannot do.
        if (i === 1 && j === 1) t.phase('fill table');
        t.dependency([i, j], sources);
        const row = dp[i];
        if (row) row[j] = value;
        t.setCell(i, j, value);
        done.push([i, j]);
        t.highlightCell(done, 'sorted');
      }
    }
    t.pointer('i', null);
    t.pointer('j', null);
    let i = m;
    let j = n;
    let out = '';
    const path: CellRef[] = [[m, n]];
    t.line(9)
      .say(
        `dp[${m}][${n}] = ${dp[m]?.[n] ?? 0}. Walk back from the corner to read the subsequence.`,
      )
      .phase('walk back');
    t.pathCell([[m, n]]);
    while (i > 0 && j > 0) {
      const ca = a[i - 1] ?? '';
      const cb = b[j - 1] ?? '';
      if (ca === cb) {
        out = ca + out;
        i--;
        j--;
        t.line(11)
          .say(`${ca} matches: it is part of the answer. Move diagonally. So far: "${out}".`)
          .pointer('cur', [i, j]);
      } else if ((dp[i - 1]?.[j] ?? 0) >= (dp[i]?.[j - 1] ?? 0)) {
        i--;
        t.line(12).say(`No match; the value came from above. Move up.`).pointer('cur', [i, j]);
      } else {
        j--;
        t.line(13).say(`No match; the value came from the left. Move left.`).pointer('cur', [i, j]);
      }
      path.unshift([i, j]);
      t.pathCell(path);
    }
    t.pointer('cur', null);
    t.line(15)
      .say(`Longest common subsequence: "${out}" (length ${out.length}).`)
      .auxiliary('result', 'map', { lcs: out, length: out.length });
    return t.finish();
  },
});
