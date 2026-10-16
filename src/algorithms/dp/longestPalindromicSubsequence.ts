import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { cleanNote, cleanString } from './input2d';
import {
  generateOneString,
  oneStringSchema,
  posLabels,
  type OneStringInput,
} from './stringDpInput';

const source = `function longestPalindromicSubsequence(s: string): string {
  const n = s.length;
  const dp = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) dp[i][i] = 1;
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      if (s[i] === s[j]) dp[i][j] = (len === 2 ? 0 : dp[i + 1][j - 1]) + 2;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j - 1]);
    }
  }
  let lo = 0, hi = n - 1, left = '', centre = '', right = '';
  while (lo <= hi) {
    if (lo === hi) { centre = s[lo]; break; }
    if (s[lo] === s[hi]) { left += s[lo]; right = s[hi] + right; lo++; hi--; }
    else if (dp[lo + 1][hi] >= dp[lo][hi - 1]) lo++;
    else hi--;
  }
  return left + centre + right;
}
`;

export const longestPalindromicSubsequence = defineAlgorithm({
  id: 'longest-palindromic-subsequence',
  name: 'Longest palindromic subsequence',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' }, space: 'O(n²)' },
  tags: ['bottom-up', '2d-table', 'strings', 'interval-dp', 'reconstruction'],
  source: { ts: source },
  inputSchema: oneStringSchema('banana'),
  generateInput: (seed) => generateOneString(seed),
  run(input: OneStringInput) {
    const s = Array.from(cleanString(input.s));
    const n = s.length;
    const cleaned = cleanNote('String s', input.s, s.join(''));
    const t = GridTracer.fromCells(
      Array.from({ length: n }, () => Array.from({ length: n }, () => null)),
      { rowLabels: posLabels(s.join('')), colLabels: posLabels(s.join('')) },
    );
    if (n === 0) {
      t.line(2)
        .say(`The string is empty, so there is no interval to fill and the answer is "".${cleaned}`)
        .auxiliary('result', 'map', { subsequence: '', length: 0 });
      return t.finish();
    }

    const dp: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    const done: CellRef[] = [];
    t.line(4).say(
      `Cell dp[i][j] holds the longest palindromic subsequence inside s[i..j]. ` +
        `A lone character is already a palindrome, so the diagonal starts at 1 and only the ` +
        `upper triangle is ever used.${cleaned}`,
    );
    for (let i = 0; i < n; i++) {
      const row = dp[i];
      if (row) row[i] = 1;
      t.setCell(i, i, 1);
      done.push([i, i]);
    }
    t.highlightCell(done, 'sorted');

    // Longer intervals depend on shorter ones, so the table fills by interval length, not by row.
    // That length is the phase the axis names: one round per width, then the walk back in.
    for (let len = 2; len <= n; len++) {
      t.line(5)
        .say(
          `Now every interval ${len} characters wide. Each one is answered from the intervals ` +
            `inside it, which the shorter widths have already settled.`,
        )
        .phase(`span ${String(len)}`);
      for (let i = 0; i + len - 1 < n; i++) {
        const j = i + len - 1;
        const ci = s[i] ?? '';
        const cj = s[j] ?? '';
        t.pointer('i', [i, i]);
        t.pointer('j', [j, j]);
        let value: number;
        if (ci === cj) {
          const inner = len === 2 ? 0 : (dp[i + 1]?.[j - 1] ?? 0);
          value = inner + 2;
          if (len === 2) {
            t.line(8).say(
              `s[${i}] = s[${j}] = "${ci}": two equal characters side by side already spell a palindrome, so dp[${i}][${j}] = 2.`,
            );
          } else {
            t.line(8)
              .say(
                `s[${i}] = s[${j}] = "${ci}": wrap that pair around the best of the inside, dp[${i + 1}][${j - 1}] = ${inner}, giving ${value}.`,
              )
              .dependency([i, j], [[i + 1, j - 1]]);
          }
        } else {
          const dropLeft = dp[i + 1]?.[j] ?? 0;
          const dropRight = dp[i]?.[j - 1] ?? 0;
          value = Math.max(dropLeft, dropRight);
          t.line(9)
            .say(
              `"${ci}" ≠ "${cj}": they cannot be the two ends, so drop one. Without s[${i}] gives ${dropLeft}, without s[${j}] gives ${dropRight}; keep ${value}.`,
            )
            .dependency(
              [i, j],
              [
                [i + 1, j],
                [i, j - 1],
              ],
            );
        }
        const row = dp[i];
        if (row) row[j] = value;
        t.setCell(i, j, value);
        done.push([i, j]);
        t.highlightCell(done, 'sorted');
      }
    }
    t.pointer('i', null);
    t.pointer('j', null);

    const best = dp[0]?.[n - 1] ?? 0;
    let lo = 0;
    let hi = n - 1;
    let left = '';
    let centre = '';
    let right = '';
    const path: CellRef[] = [[0, n - 1]];
    t.line(12)
      .say(
        `dp[0][${n - 1}] = ${best} covers the whole string. Walk the interval inwards to read the palindrome itself.`,
      )
      .phase('walk in');
    t.pathCell(path);
    while (lo <= hi) {
      const cl = s[lo] ?? '';
      const ch = s[hi] ?? '';
      if (lo === hi) {
        centre = cl;
        t.line(14)
          .say(`One position is left over: "${cl}" becomes the centre of the palindrome.`)
          .pointer('cur', [lo, hi]);
        break;
      }
      if (cl === ch) {
        left += cl;
        right = ch + right;
        lo++;
        hi--;
        t.line(15)
          .say(
            `"${cl}" sits at both ends, so it wraps the answer. Outside so far: "${left}...${right}".`,
          )
          .pointer('cur', [lo, hi]);
      } else if ((dp[lo + 1]?.[hi] ?? 0) >= (dp[lo]?.[hi - 1] ?? 0)) {
        lo++;
        t.line(16)
          .say(`The value came from dropping s[${lo - 1}]; move the left end in.`)
          .pointer('cur', [lo, hi]);
      } else {
        hi--;
        t.line(17)
          .say(`The value came from dropping s[${hi + 1}]; move the right end in.`)
          .pointer('cur', [lo, hi]);
      }
      if (lo <= hi) {
        path.push([lo, hi]);
        t.pathCell(path);
      }
    }
    t.pointer('cur', null);
    const out = left + centre + right;
    t.line(19)
      .say(
        `Longest palindromic subsequence: "${out}" (${plural(out.length, 'character')}), which reads the same in both directions.`,
      )
      .auxiliary('result', 'map', { subsequence: out, length: out.length });
    return t.finish();
  },
});
