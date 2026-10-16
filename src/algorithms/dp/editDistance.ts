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

const source = `function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1];
      else dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}
`;

export const editDistance = defineAlgorithm({
  id: 'edit-distance',
  name: 'Edit distance (Levenshtein)',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(m·n)', average: 'O(m·n)', worst: 'O(m·n)' }, space: 'O(m·n)' },
  tags: ['bottom-up', '2d-table', 'strings', 'reconstruction', 'levenshtein'],
  source: { ts: source },
  inputSchema: twoStringSchema('kitten', 'sitting'),
  generateInput: (seed) => generateTwoStrings(seed, 'abc'),
  run(input: TwoStringInput) {
    const a = Array.from(cleanString(input.a));
    const b = Array.from(cleanString(input.b));
    const m = a.length;
    const n = b.length;
    const t = GridTracer.fromCells(
      Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => null)),
      { rowLabels: charLabels(a.join('')), colLabels: charLabels(b.join('')) },
    );
    const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
      Array.from({ length: n + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)),
    );
    t.line(2).say(
      `Turning a prefix into the empty string takes one deletion per character.${cleanNote('String a', input.a, a.join(''))}${cleanNote('String b', input.b, b.join(''))}`,
    );
    for (let i = 0; i <= m; i++) t.setCell(i, 0, i);
    t.line(3).say('Building a prefix from the empty string takes one insertion per character.');
    for (let j = 0; j <= n; j++) t.setCell(0, j, j);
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
          value = dp[i - 1]?.[j - 1] ?? 0;
          sources = [[i - 1, j - 1]];
          t.line(6).say(`${ca} = ${cb}: no edit needed, copy the diagonal (${value}).`);
        } else {
          const del = dp[i - 1]?.[j] ?? 0;
          const ins = dp[i]?.[j - 1] ?? 0;
          const rep = dp[i - 1]?.[j - 1] ?? 0;
          value = 1 + Math.min(del, ins, rep);
          sources = [
            [i - 1, j],
            [i, j - 1],
            [i - 1, j - 1],
          ];
          t.line(7).say(
            `${ca} ≠ ${cb}: 1 + min(delete ${del}, insert ${ins}, replace ${rep}) = ${value}.`,
          );
        }
        // Two phases: the table is filled, then walked back to read one edit script out of it.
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
    const distance = dp[m]?.[n] ?? 0;
    let i = m;
    let j = n;
    const path: CellRef[] = [[m, n]];
    const ops: string[] = [];
    t.line(10)
      .say(`Edit distance ${distance}. Walk back to read one shortest edit script.`)
      .phase('walk back');
    t.pathCell([[m, n]]);
    while (i > 0 || j > 0) {
      const ca = a[i - 1] ?? '';
      const cb = b[j - 1] ?? '';
      const cur = dp[i]?.[j] ?? 0;
      let op: string;
      if (i > 0 && j > 0 && ca === cb && cur === (dp[i - 1]?.[j - 1] ?? 0)) {
        op = `keep ${ca}`;
        i--;
        j--;
      } else if (i > 0 && j > 0 && cur === (dp[i - 1]?.[j - 1] ?? 0) + 1) {
        op = `replace ${ca} with ${cb}`;
        i--;
        j--;
      } else if (i > 0 && cur === (dp[i - 1]?.[j] ?? 0) + 1) {
        op = `delete ${ca}`;
        i--;
      } else {
        op = `insert ${cb}`;
        j--;
      }
      ops.unshift(op);
      path.unshift([i, j]);
      t.line(10)
        .say(`${op[0]?.toUpperCase() ?? ''}${op.slice(1)}.`)
        .pointer('cur', [i, j]);
      t.pathCell(path);
    }
    t.pointer('cur', null);
    t.line(10)
      .say(
        `"${a.join('')}" → "${b.join('')}" in ${distance} edit${distance === 1 ? '' : 's'}: ${ops.filter((o) => !o.startsWith('keep')).join(', ') || 'none'}.`,
      )
      .auxiliary('result', 'map', { distance, script: ops });
    return t.finish();
  },
});
