import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/* ------------------------------------------------------------------ matrix chain */

export interface ChainInput {
  dims: number[];
}

export const chainSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'dims',
      label: 'Dimensions (n + 1 of them for n matrices)',
      size: { min: 3, max: 7, default: 5 },
      range: [1, 40],
    },
  ],
};

export function chainDims(input: ChainInput): number[] {
  const raw = input.dims.filter((d) => Number.isFinite(d)).map((d) => Math.max(1, Math.round(d)));
  return raw.length >= 3 ? raw.slice(0, 7) : [10, 30, 5, 60];
}

/**
 * Dimensions whose best order costs distinctly less than the worst. A chain where every
 * parenthesisation costs the same is a table nobody needed, and an unconstrained draw produces
 * one often: it happens whenever the dimensions are all close together.
 */
export function generateChain(seed: number): ChainInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 300; attempt++) {
    const n = rng.int(4, 6);
    const dims = Array.from({ length: n }, () => rng.int(2, 40));
    const { best, worst } = chainCosts(dims);
    if (best > 0 && worst >= best * 2) return { dims };
  }
  // Verified below: the best order costs 4500 and the worst 27000, a factor of six.
  return { dims: [10, 30, 5, 60] };
}

/**
 * The cheapest and dearest parenthesisation, both by brute force over every split. Written from
 * the definition and used as the reference: the page is checked against this, not against itself.
 */
export function chainCosts(dims: readonly number[]): { best: number; worst: number } {
  const n = dims.length - 1;
  const solve = (pick: (a: number, b: number) => number): number => {
    const memo = new Map<string, number>();
    const go = (i: number, j: number): number => {
      if (i === j) return 0;
      const key = `${String(i)}:${String(j)}`;
      const seen = memo.get(key);
      if (seen !== undefined) return seen;
      let acc = pick === Math.min ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      for (let k = i; k < j; k++) {
        const cost =
          go(i, k) + go(k + 1, j) + (dims[i] ?? 0) * (dims[k + 1] ?? 0) * (dims[j + 1] ?? 0);
        acc = pick(acc, cost);
      }
      memo.set(key, acc);
      return acc;
    };
    return n <= 0 ? 0 : go(0, n - 1);
  };
  return { best: solve(Math.min), worst: solve(Math.max) };
}

/* ------------------------------------------------------------------ egg drop */

export interface EggInput {
  eggs: number;
  floors: number;
}

export const eggSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'eggs', label: 'Eggs', range: [1, 4], default: 2 },
    { kind: 'int', key: 'floors', label: 'Floors', range: [2, 12], default: 10 },
  ],
};

export function eggShape(input: EggInput): { eggs: number; floors: number } {
  return {
    eggs: Math.max(1, Math.min(4, Math.round(input.eggs))),
    floors: Math.max(2, Math.min(12, Math.round(input.floors))),
  };
}

/**
 * Two eggs is the case worth watching: one egg forces a linear walk and four is so generous that
 * the answer is the binary-search bound and the eggs never bind. The generator varies the floors
 * and keeps the eggs where the trade-off is visible.
 */
export function generateEgg(seed: number): EggInput {
  return { eggs: 2 + (seed % 2), floors: 8 + (seed % 5) };
}

/**
 * The fewest drops that always suffice, by brute force over every floor you could try first.
 * Written from the definition: try floor f, and either the egg breaks (e - 1 eggs, f - 1 floors
 * below) or it does not (e eggs, k - f floors above); you must survive the worse of the two.
 */
export function referenceDrops(eggs: number, floors: number): number {
  const memo = new Map<string, number>();
  const go = (e: number, k: number): number => {
    if (k <= 1 || e === 1) return k;
    const key = `${String(e)}:${String(k)}`;
    const seen = memo.get(key);
    if (seen !== undefined) return seen;
    let best = Number.POSITIVE_INFINITY;
    for (let f = 1; f <= k; f++)
      best = Math.min(best, 1 + Math.max(go(e - 1, f - 1), go(e, k - f)));
    memo.set(key, best);
    return best;
  };
  return go(eggs, floors);
}

/* ------------------------------------------------------------------ word break */

export interface WordInput {
  text: string;
  words: string;
}

export const DICTIONARY = ['a', 'and', 'cat', 'cats', 'dog', 'dogs', 'sand'];

export const wordSchema: InputSchema = {
  fields: [
    { kind: 'string', key: 'text', label: 'Text', maxLength: 14, default: 'catsanddog' },
    {
      kind: 'string',
      key: 'words',
      label: 'Dictionary (comma separated)',
      maxLength: 60,
      default: DICTIONARY.join(','),
    },
  ],
};

export function wordsOf(input: { words?: string }): string[] {
  const parts = (input.words ?? '')
    .split(',')
    .map((w) =>
      w
        .trim()
        .toLowerCase()
        .replace(/[^a-z]/g, ''),
    )
    .filter((w) => w.length > 0);
  return parts.length > 0 ? [...new Set(parts)].sort() : [...DICTIONARY];
}

export function textOf(input: { text?: string }): string {
  const clean = (input.text ?? '').toLowerCase().replace(/[^a-z]/g, '');
  return clean.length > 0 ? clean.slice(0, 14) : 'catsanddog';
}

/**
 * Texts that can be cut, alternating with one that cannot. A page that only ever succeeds never
 * shows the row of falses that is half the lesson.
 */
export function generateWordBreak(seed: number): WordInput {
  const texts = ['catsanddog', 'catsandog', 'sandcatdog', 'dogsandcat'];
  return { text: texts[seed % texts.length] ?? 'catsanddog', words: DICTIONARY.join(',') };
}

/** Whether the text splits into dictionary words, by brute force over every cut position. */
export function referenceBreakable(text: string, words: readonly string[]): boolean {
  const set = new Set(words);
  const seen = new Map<number, boolean>();
  const go = (at: number): boolean => {
    if (at === text.length) return true;
    const memo = seen.get(at);
    if (memo !== undefined) return memo;
    let ok = false;
    for (let end = at + 1; end <= text.length && !ok; end++)
      if (set.has(text.slice(at, end))) ok = go(end);
    seen.set(at, ok);
    return ok;
  };
  return go(0);
}

/** The fewest cuts that leave every piece a palindrome. */
export function referenceCuts(text: string): number {
  const n = text.length;
  const isPal = (i: number, j: number): boolean => {
    for (let a = i, b = j; a < b; a++, b--) if (text[a] !== text[b]) return false;
    return true;
  };
  const best = Array.from({ length: n + 1 }, () => Number.POSITIVE_INFINITY);
  best[0] = -1;
  for (let j = 1; j <= n; j++)
    for (let i = 0; i < j; i++)
      if (isPal(i, j - 1)) best[j] = Math.min(best[j] ?? 0, (best[i] ?? 0) + 1);
  return best[n] ?? 0;
}

export const partitionSchema: InputSchema = {
  fields: [{ kind: 'string', key: 'text', label: 'Text', maxLength: 12, default: 'aabxbaa' }],
};

/**
 * Strings with palindromes inside them, so the cuts are worth making. A string of distinct
 * letters needs a cut between every pair and shows nothing about the table.
 */
export function generatePartition(seed: number): { text: string } {
  const texts = ['aabxbaa', 'banana', 'abacdc', 'racecarx'];
  return { text: texts[seed % texts.length] ?? 'aabxbaa' };
}
