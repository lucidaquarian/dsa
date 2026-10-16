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
import { generateMergePair } from './stringDpInput';

const source = `function shortestCommonSupersequence(a: string, b: string): string {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1;
      else dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  let i = a.length, j = b.length, out = '';
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) { out = a[i - 1] + out; i--; j--; }
    else if (dp[i - 1][j] <= dp[i][j - 1]) { out = a[i - 1] + out; i--; }
    else { out = b[j - 1] + out; j--; }
  }
  while (i > 0) out = a[--i] + out;
  while (j > 0) out = b[--j] + out;
  return out;
}
`;

export const shortestCommonSupersequence = defineAlgorithm({
  id: 'shortest-common-supersequence',
  name: 'Shortest common supersequence',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(m·n)', average: 'O(m·n)', worst: 'O(m·n)' }, space: 'O(m·n)' },
  tags: ['bottom-up', '2d-table', 'strings', 'reconstruction'],
  source: { ts: source },
  inputSchema: twoStringSchema('abac', 'cab'),
  generateInput: (seed) => generateMergePair(seed),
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
    t.line(3).say(
      `dp[i][j] is the length of the shortest string that has both prefixes as subsequences. ` +
        `Merging a prefix with nothing just copies it, so the first column counts the characters of a.` +
        `${cleanNote('String a', input.a, a.join(''))}${cleanNote('String b', input.b, b.join(''))}`,
    );
    for (let i = 0; i <= m; i++) t.setCell(i, 0, i);
    t.line(4).say('The first row is the same argument the other way round.');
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
          const diagonal = dp[i - 1]?.[j - 1] ?? 0;
          value = diagonal + 1;
          sources = [[i - 1, j - 1]];
          t.line(7).say(
            `"${ca}" = "${cb}": one written character serves both strings, so dp[${i - 1}][${j - 1}] + 1 = ${value}. This is a character the longest common subsequence keeps, and it is the only kind that is ever paid for once.`,
          );
        } else {
          const fromA = dp[i - 1]?.[j] ?? 0;
          const fromB = dp[i]?.[j - 1] ?? 0;
          value = 1 + Math.min(fromA, fromB);
          sources = [
            [i - 1, j],
            [i, j - 1],
          ];
          t.line(8).say(
            `"${ca}" ≠ "${cb}": one of them has to be written on its own, so 1 + min(write "${ca}" after ${fromA}, write "${cb}" after ${fromB}) = ${value}. The subsequence table discards the loser here; this one keeps it.`,
          );
        }
        // Two phases: the table is filled, then walked back to spell the merge out.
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

    const total = dp[m]?.[n] ?? 0;
    // The two problems are the same table read two ways: the supersequence writes every
    // character of both strings, and only the shared ones are paid for once instead of twice.
    const shared = m + n - total;
    let i = m;
    let j = n;
    let out = '';
    const path: CellRef[] = [[m, n]];
    t.line(11)
      .say(
        `dp[${m}][${n}] = ${total}, and ${m} + ${n} − ${shared} = ${total}: the longest common subsequence is ${plural(shared, 'character')} long, and those are exactly the characters written once rather than twice. Walk back to spell the merge out.`,
      )
      .phase('walk back');
    t.pathCell(path);
    while (i > 0 && j > 0) {
      const ca = a[i - 1] ?? '';
      const cb = b[j - 1] ?? '';
      if (ca === cb) {
        out = ca + out;
        i--;
        j--;
        t.line(13)
          .say(`"${ca}" is shared, so write it once and step diagonally. So far: "${out}".`)
          .pointer('cur', [i, j]);
      } else if ((dp[i - 1]?.[j] ?? 0) <= (dp[i]?.[j - 1] ?? 0)) {
        out = ca + out;
        i--;
        t.line(14)
          .say(`The cheaper neighbour is above, so "${ca}" goes in alone. So far: "${out}".`)
          .pointer('cur', [i, j]);
      } else {
        out = cb + out;
        j--;
        t.line(15)
          .say(`The cheaper neighbour is to the left, so "${cb}" goes in alone. So far: "${out}".`)
          .pointer('cur', [i, j]);
      }
      path.unshift([i, j]);
      t.pathCell(path);
    }
    while (i > 0) {
      i--;
      out = (a[i] ?? '') + out;
      t.line(17)
        .say(`String b is used up; the rest of a goes in front. So far: "${out}".`)
        .pointer('cur', [i, j]);
      path.unshift([i, j]);
      t.pathCell(path);
    }
    while (j > 0) {
      j--;
      out = (b[j] ?? '') + out;
      t.line(18)
        .say(`String a is used up; the rest of b goes in front. So far: "${out}".`)
        .pointer('cur', [i, j]);
      path.unshift([i, j]);
      t.pathCell(path);
    }
    t.pointer('cur', null);
    t.line(19)
      .say(
        `Shortest common supersequence: "${out}" (${plural(out.length, 'character')}). Both "${a.join('')}" and "${b.join('')}" are subsequences of it: cross out the characters written for the other string alone and the one you want is still there, in order.`,
      )
      .auxiliary('result', 'map', {
        supersequence: out,
        length: out.length,
        lcsLength: shared,
      });
    return t.finish();
  },
});
