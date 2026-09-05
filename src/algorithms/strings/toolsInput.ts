import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface PairOfWords {
  a: string;
  b: string;
}

export const MAX_WORD = 12;

export function wordPairSchema(a: string, b: string): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'a', label: 'First word', maxLength: MAX_WORD, default: a },
      { kind: 'string', key: 'b', label: 'Second word', maxLength: MAX_WORD, default: b },
    ],
  };
}

/** Sorting the characters and comparing — the obvious check, and the reference for the counting one. */
export const isAnagramBySorting = (a: string, b: string): boolean =>
  Array.from(a).sort().join('') === Array.from(b).sort().join('');

const ANAGRAMS: [string, string][] = [
  ['listen', 'silent'],
  ['triangle', 'integral'],
  ['dusty', 'study'],
  ['acmegh', 'megach'],
  ['stressed', 'desserts'],
];

const NEAR_MISSES: [string, string][] = [
  // Mostly the same length and the same letters but for one, so the counting has to do the work.
  ['listen', 'silenr'],
  ['banana', 'bananb'],
  ['abcabc', 'abcabb'],
  ['rat', 'car'],
  // One pair of different lengths, so the shortcut that settles those is reachable too.
  ['dusty', 'sturdy'],
];

/**
 * Half anagrams, half near misses. Most near misses share a length, so the counting has to do the
 * work rather than the length check settling it — but one pair does differ in length, because
 * that shortcut is a branch of the page and needs to be reachable.
 */
export function generateWordPair(seed: number): PairOfWords {
  const rng = createRng(seed);
  const pool = rng.next() < 0.5 ? ANAGRAMS : NEAR_MISSES;
  const pick = pool[rng.int(0, pool.length - 1)] ?? ANAGRAMS[0];
  return {
    a: (pick?.[0] ?? 'listen').slice(0, MAX_WORD),
    b: (pick?.[1] ?? 'silent').slice(0, MAX_WORD),
  };
}

export interface RunsInput {
  text: string;
}

export const MAX_RUNS_TEXT = 20;

export function runsSchema(text: string): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'text', label: 'Text', maxLength: MAX_RUNS_TEXT, default: text },
    ],
  };
}

/** Reads the encoding back. If this does not return the input, the encoder is wrong. */
export function runLengthDecode(encoded: string): string {
  let out = '';
  let digits = '';
  for (const c of encoded) {
    if (/[0-9]/.test(c)) digits += c;
    else {
      out += c.repeat(Number(digits || '1'));
      digits = '';
    }
  }
  return out;
}

const RUNS = [
  'aaabbbccccd',
  'wwwwaaadexxxxxxywww',
  'aabcccccaaa',
  'abcdefg',
  'aaaaaaaaaaaa',
  'aabbccddee',
  'zzzzzyyxxxw',
];

/**
 * Text with runs of several lengths, including at least one run of one: a text of long runs makes
 * the encoding look like a free win, and the single characters are where it costs more than it
 * saves.
 */
export function generateRunsInput(seed: number): RunsInput {
  const rng = createRng(seed);
  if (rng.next() < 0.6) {
    const pick = RUNS[rng.int(0, RUNS.length - 1)] ?? 'aaabbbccccd';
    return { text: pick.slice(0, MAX_RUNS_TEXT) };
  }
  const alphabet = 'abc';
  for (let attempt = 0; attempt < 200; attempt++) {
    let text = '';
    while (text.length < rng.int(10, MAX_RUNS_TEXT)) {
      const c = alphabet[rng.int(0, 2)] ?? 'a';
      text += c.repeat(rng.int(1, 4));
    }
    text = text.slice(0, MAX_RUNS_TEXT);
    const lengths = (text.match(/(.)\1*/g) ?? []).map((run) => run.length);
    if (lengths.includes(1) && lengths.some((n) => n >= 3)) return { text };
  }
  return { text: 'aaabbbccccd' };
}
