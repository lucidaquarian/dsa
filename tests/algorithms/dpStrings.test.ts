import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { longestCommonSubstring } from '@/algorithms/dp/longestCommonSubstring';
import { longestPalindromicSubsequence } from '@/algorithms/dp/longestPalindromicSubsequence';
import { shortestCommonSupersequence } from '@/algorithms/dp/shortestCommonSupersequence';
import { posLabels } from '@/algorithms/dp/stringDpInput';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastGrid = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const result = (trace: Trace<'grid'>) =>
  lastGrid(trace).auxiliary.result?.state as {
    substring?: string;
    subsequence?: string;
    supersequence?: string;
    lcsLength?: number;
    length: number;
  };

const lps = (s: string) => result(longestPalindromicSubsequence.run({ s }));
const lcsub = (a: string, b: string) => result(longestCommonSubstring.run({ a, b }));
const scs = (a: string, b: string) => result(shortestCommonSupersequence.run({ a, b }));

/**
 * Independent reference for the palindromic subsequence: the LPS of `s` is the LCS of `s` with
 * its own reverse. That is a different recurrence over a different table, so a bug in the
 * interval DP cannot hide inside it.
 */
function refLcsLength(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const row = dp[i];
      if (!row) continue;
      row[j] =
        a[i - 1] === b[j - 1]
          ? (dp[i - 1]?.[j - 1] ?? 0) + 1
          : Math.max(dp[i - 1]?.[j] ?? 0, dp[i]?.[j - 1] ?? 0);
    }
  return dp[a.length]?.[b.length] ?? 0;
}

const reverse = (s: string): string => Array.from(s).reverse().join('');
const refLpsLength = (s: string): number => refLcsLength(s, reverse(s));

/** Independent reference for the substring: try every pair of start positions and extend. */
function refLongestCommonSubstring(a: string, b: string): string {
  let best = '';
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k > best.length) best = a.slice(i, i + k);
    }
  return best;
}

/**
 * Brute force: is there any string of exactly `len` characters holding both `a` and `b`? A
 * supersequence never needs a character from outside `a` and `b` — deleting a foreign character
 * leaves both subsequences intact and makes it shorter — so the search alphabet is theirs.
 * Appending to a supersequence keeps it one, so checking `answer.length - 1` alone proves
 * minimality.
 */
function someSupersequenceOfLength(a: string, b: string, len: number): boolean {
  const alphabet = [...new Set(Array.from(a + b))];
  if (alphabet.length ** len > 300000) throw new Error(`search space too large for ${a}/${b}`);
  const search = (prefix: string): boolean =>
    prefix.length === len
      ? isSubsequence(a, prefix) && isSubsequence(b, prefix)
      : alphabet.some((c) => search(prefix + c));
  return search('');
}

function isSubsequence(sub: string, s: string): boolean {
  let k = 0;
  for (const ch of s) if (k < sub.length && sub[k] === ch) k++;
  return k === sub.length;
}

const word = fc.stringMatching(/^[abc]{0,8}$/);

describe('Longest palindromic subsequence', () => {
  it('matches the LCS-with-reverse reference on seeded inputs and on arbitrary words', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = longestPalindromicSubsequence.generateInput(seed);
      const s = input.s;
      expect(lps(s).length, `seed ${seed} (${s})`).toBe(refLpsLength(s));
    }
    fc.assert(
      fc.property(word, (s) => {
        expect(lps(s).length).toBe(refLpsLength(s));
      }),
      { numRuns: 200 },
    );
  });

  it('reconstructs a real palindromic subsequence of the input, of exactly that length', () => {
    fc.assert(
      fc.property(word, (s) => {
        const r = lps(s);
        const out = r.subsequence ?? '';
        expect(out).toBe(reverse(out));
        expect(isSubsequence(out, s)).toBe(true);
        expect(out.length).toBe(r.length);
        expect(out.length).toBe(refLpsLength(s));
      }),
      { numRuns: 200 },
    );
    for (let seed = 1; seed <= 16; seed++) {
      const { s } = longestPalindromicSubsequence.generateInput(seed);
      const out = lps(s).subsequence ?? '';
      expect(out, `seed ${seed} (${s})`).toBe(reverse(out));
      expect(isSubsequence(out, s), `seed ${seed} (${s})`).toBe(true);
    }
  });

  it('fills only the upper triangle, by increasing interval length', () => {
    const trace = longestPalindromicSubsequence.run({ s: 'banana' });
    const grid = lastGrid(trace);
    expect(grid.rowLabels).toEqual(posLabels('banana'));
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) expect(grid.cells[i]?.[j] === null, `cell ${i},${j}`).toBe(j < i);
    // Every cell is written only after all three shorter intervals it reads from already hold
    // a value: filling the table row by row would read a blank cell here.
    const filledAt = new Map<string, number>();
    let checked = 0;
    trace.events.forEach((event, k) => {
      if (event.type !== 'setCell') return;
      if (event.col - event.row >= 2) {
        for (const key of [
          `${event.row + 1},${event.col - 1}`,
          `${event.row + 1},${event.col}`,
          `${event.row},${event.col - 1}`,
        ]) {
          const when = filledAt.get(key);
          expect(when, `${key} must be filled before ${event.row},${event.col}`).toBeDefined();
          expect(when ?? Infinity).toBeLessThan(k);
          checked++;
        }
      }
      filledAt.set(`${event.row},${event.col}`, k);
    });
    expect(checked).toBeGreaterThan(0);
    expect(lps('banana').subsequence).toBe('anana');
  });

  it('handles empty, single-character and all-equal strings', () => {
    expect(lps('')).toEqual({ subsequence: '', length: 0 });
    expect(lps('a')).toEqual({ subsequence: 'a', length: 1 });
    expect(lps('aaaa')).toEqual({ subsequence: 'aaaa', length: 4 });
    expect(lps('abcd').length).toBe(1);
    expect(lps('racecar')).toEqual({ subsequence: 'racecar', length: 7 });
  });
});

describe('Longest common substring', () => {
  it('matches a brute-force scan over every pair of start positions', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { a, b } = longestCommonSubstring.generateInput(seed);
      expect(lcsub(a, b).length, `seed ${seed} (${a}/${b})`).toBe(
        refLongestCommonSubstring(a, b).length,
      );
    }
    fc.assert(
      fc.property(word, word, (a, b) => {
        expect(lcsub(a, b).length).toBe(refLongestCommonSubstring(a, b).length);
      }),
      { numRuns: 200 },
    );
  });

  it('reports a run that really occurs in both strings', () => {
    fc.assert(
      fc.property(word, word, (a, b) => {
        const r = lcsub(a, b);
        const sub = r.substring ?? '';
        expect(sub.length).toBe(r.length);
        expect(a.includes(sub)).toBe(true);
        expect(b.includes(sub)).toBe(true);
        expect(sub.length).toBe(refLongestCommonSubstring(a, b).length);
      }),
      { numRuns: 200 },
    );
    for (let seed = 1; seed <= 16; seed++) {
      const { a, b } = longestCommonSubstring.generateInput(seed);
      const sub = lcsub(a, b).substring ?? '';
      expect(a.includes(sub) && b.includes(sub), `seed ${seed} (${a}/${b})`).toBe(true);
    }
  });

  it('resets on a mismatch, so it is strictly shorter than the subsequence when they differ', () => {
    // "banana" is a subsequence of "bandana" in full, but the longest shared run is "ban".
    const r = lcsub('banana', 'bandana');
    expect(refLcsLength('banana', 'bandana')).toBe(6);
    expect(r.substring).toBe('ban');
    expect(r.length).toBe(3);
    expect(r.length).toBeLessThan(refLcsLength('banana', 'bandana'));
    // A mismatch must write a literal 0, never carry the neighbour across.
    const grid = lastGrid(longestCommonSubstring.run({ a: 'abc', b: 'axc' }));
    expect(grid.cells).toEqual([
      [0, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 1],
    ]);
    const messages = longestCommonSubstring
      .run({ a: 'abc', b: 'axc' })
      .events.map((e) => e.message ?? '')
      .join('\n');
    expect(messages).toContain('resets to 0');
    expect(messages).toContain('longest common subsequence');
  });

  it('handles empty strings and pairs with nothing in common', () => {
    expect(lcsub('', '')).toEqual({ substring: '', length: 0 });
    expect(lcsub('abc', '')).toEqual({ substring: '', length: 0 });
    expect(lcsub('abc', 'xyz')).toEqual({ substring: '', length: 0 });
    expect(lcsub('abc', 'abc')).toEqual({ substring: 'abc', length: 3 });
  });
});

describe('Shortest common supersequence', () => {
  it('contains both inputs as subsequences, on seeded inputs and on arbitrary words', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { a, b } = shortestCommonSupersequence.generateInput(seed);
      const out = scs(a, b).supersequence ?? '';
      expect(isSubsequence(a, out), `seed ${seed} (${a}/${b}) holds a`).toBe(true);
      expect(isSubsequence(b, out), `seed ${seed} (${a}/${b}) holds b`).toBe(true);
    }
    fc.assert(
      fc.property(word, word, (a, b) => {
        const r = scs(a, b);
        const out = r.supersequence ?? '';
        expect(isSubsequence(a, out)).toBe(true);
        expect(isSubsequence(b, out)).toBe(true);
        expect(out.length).toBe(r.length);
      }),
      { numRuns: 200 },
    );
  });

  it('is exactly m + n - LCS long, with the LCS from the independent reference', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { a, b } = shortestCommonSupersequence.generateInput(seed);
      const r = scs(a, b);
      expect(r.length, `seed ${seed} (${a}/${b})`).toBe(a.length + b.length - refLcsLength(a, b));
      expect(r.lcsLength, `seed ${seed} (${a}/${b})`).toBe(refLcsLength(a, b));
    }
    fc.assert(
      fc.property(word, word, (a, b) => {
        expect(scs(a, b).length).toBe(a.length + b.length - refLcsLength(a, b));
      }),
      { numRuns: 200 },
    );
  });

  it('is minimal: no shorter string holds both (brute force over the alphabet)', () => {
    for (const [a, b] of [
      ['abac', 'cab'],
      ['abc', 'xyz'],
      ['aab', 'bba'],
      ['abcd', 'bcda'],
      ['aa', 'aaa'],
      ['ab', 'ba'],
    ] as [string, string][]) {
      const out = scs(a, b).supersequence ?? '';
      expect(someSupersequenceOfLength(a, b, out.length), `${a}/${b} at ${out.length}`).toBe(true);
      if (out.length > 0)
        expect(
          someSupersequenceOfLength(a, b, out.length - 1),
          `${a}/${b} has one shorter than ${out.length}`,
        ).toBe(false);
    }
    fc.assert(
      fc.property(fc.stringMatching(/^[ab]{0,4}$/), fc.stringMatching(/^[ab]{0,4}$/), (a, b) => {
        const out = scs(a, b).supersequence ?? '';
        if (out.length === 0) return;
        expect(someSupersequenceOfLength(a, b, out.length - 1)).toBe(false);
      }),
      { numRuns: 150 },
    );
  });

  it('lays disjoint strings end to end and narrates the m + n - LCS arithmetic', () => {
    const r = scs('abc', 'xyz');
    expect(r.length).toBe(6);
    expect(r.lcsLength).toBe(0);
    expect(['abcxyz', 'xyzabc']).toContain(r.supersequence);
    expect(scs('abc', '')).toEqual({ supersequence: 'abc', length: 3, lcsLength: 0 });
    expect(scs('', '')).toEqual({ supersequence: '', length: 0, lcsLength: 0 });
    expect(scs('abac', 'cab').length).toBe(5);
    const messages = shortestCommonSupersequence
      .run({ a: 'abac', b: 'cab' })
      .events.map((e) => e.message ?? '')
      .join('\n');
    expect(messages).toContain('4 + 3 − 2 = 5');
    expect(messages).toContain('longest common subsequence');
  });
});

describe('lines, narration and determinism', () => {
  const metas = [
    longestPalindromicSubsequence,
    longestCommonSubstring,
    shortestCommonSupersequence,
  ] as AlgorithmMeta[];

  it('references only real, executable source lines and repeats a trace exactly', () => {
    for (const meta of metas) {
      for (let seed = 1; seed <= 16; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        expect(meta.run(input)).toEqual(trace);
      }
    }
    expectValidLineReferences(
      longestPalindromicSubsequence,
      longestPalindromicSubsequence.run({ s: '' }),
    );
    expectValidLineReferences(
      longestPalindromicSubsequence,
      longestPalindromicSubsequence.run({ s: 'a' }),
    );
    expectValidLineReferences(longestCommonSubstring, longestCommonSubstring.run({ a: '', b: '' }));
    expectValidLineReferences(
      longestCommonSubstring,
      longestCommonSubstring.run({ a: 'abc', b: 'xyz' }),
    );
    expectValidLineReferences(
      shortestCommonSupersequence,
      shortestCommonSupersequence.run({ a: '', b: '' }),
    );
    expectValidLineReferences(
      shortestCommonSupersequence,
      shortestCommonSupersequence.run({ a: 'abc', b: '' }),
    );
    expectValidLineReferences(
      shortestCommonSupersequence,
      shortestCommonSupersequence.run({ a: '', b: 'abc' }),
    );
  });

  it('ends with a different description than it started with', () => {
    for (const meta of metas) {
      const trace = meta.run(meta.generateInput(3));
      const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const before = describeSnapshot(trace.structure, trace.initial);
      const after = describeSnapshot(trace.structure, last);
      expect(after, meta.id).not.toBe(before);
      expect(after.endsWith('.'), meta.id).toBe(true);
      expect(after, meta.id).not.toContain('undefined');
      expect(after, meta.id).not.toContain('NaN');
    }
  });

  it('never narrates a count of one with a plural noun, and clears its pointers', () => {
    const nouns = /\b1 (cells|characters|moves|rows|steps|values|ways|reads|writes)\b/;
    for (const meta of metas) {
      for (let seed = 1; seed <= 16; seed++) {
        const trace = meta.run(meta.generateInput(seed));
        for (const event of trace.events)
          expect(nouns.test(event.message ?? ''), event.message ?? '').toBe(false);
        const last = (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial) as GridSnapshot;
        expect(last.pointers).toEqual({});
      }
    }
  });
});
