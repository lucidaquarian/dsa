import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { TwoStringInput } from './input2d';

/** A single string, for the interval DP that reads one string from both ends. */
export interface OneStringInput {
  s: string;
}

export function oneStringSchema(s: string, maxLength = 8): InputSchema {
  return {
    fields: [{ kind: 'string', key: 's', label: 'String s', maxLength, default: s }],
  };
}

/**
 * Words with a palindromic subsequence worth reading: a run of random letters usually
 * answers 2 or 3, which makes the reconstruction look like an accident rather than a walk.
 */
const PALINDROMIC_WORDS = [
  'banana',
  'racecar',
  'bbabcba',
  'abcbdca',
  'deified',
  'abacaxb',
  'ababbca',
  'cbbdabc',
];

export function generateOneString(seed: number, alphabet = 'abc'): OneStringInput {
  const rng = createRng(seed);
  if (rng.next() < 0.5) {
    return { s: PALINDROMIC_WORDS[rng.int(0, PALINDROMIC_WORDS.length - 1)] ?? 'banana' };
  }
  const length = rng.int(4, 8);
  return {
    s: Array.from({ length }, () => alphabet[rng.int(0, alphabet.length - 1)] ?? 'a').join(''),
  };
}

/**
 * Pairs that share a contiguous block, so the table has a diagonal run to find. Several also
 * separate the two questions: "banana" and "bandana" share six characters as a subsequence
 * but only three in a row.
 */
const SHARED_BLOCK_PAIRS: [string, string][] = [
  ['banana', 'bandana'],
  ['abcdef', 'zabcdf'],
  ['sunday', 'saturday'],
  ['kitten', 'sitting'],
  ['aabbcc', 'bbccaa'],
  ['abcabc', 'bcabca'],
  ['ABCBDAB', 'BDCABA'],
  ['tortoise', 'torso'],
];

export function generateSharedBlockPair(seed: number, alphabet = 'abc'): TwoStringInput {
  const rng = createRng(seed);
  if (rng.next() < 0.5) {
    const pair = SHARED_BLOCK_PAIRS[rng.int(0, SHARED_BLOCK_PAIRS.length - 1)] ?? [
      'banana',
      'bandana',
    ];
    return { a: pair[0], b: pair[1] };
  }
  const word = (length: number) =>
    Array.from({ length }, () => alphabet[rng.int(0, alphabet.length - 1)] ?? 'a').join('');
  return { a: word(rng.int(4, 7)), b: word(rng.int(4, 7)) };
}

/**
 * Pairs for the merge problems. Some overlap heavily, so the supersequence is much shorter than
 * the two strings laid end to end; `abc`/`xyz` share nothing, so the only merge is one after
 * the other.
 */
const MERGE_PAIRS: [string, string][] = [
  ['abac', 'cab'],
  ['geek', 'eke'],
  ['abcd', 'xycd'],
  ['abc', 'xyz'],
  ['bcaaba', 'abcbca'],
  ['dynamic', 'static'],
  ['banana', 'bandana'],
  ['aggtab', 'gxtxayb'],
];

export function generateMergePair(seed: number, alphabet = 'abc'): TwoStringInput {
  const rng = createRng(seed);
  if (rng.next() < 0.5) {
    const pair = MERGE_PAIRS[rng.int(0, MERGE_PAIRS.length - 1)] ?? ['abac', 'cab'];
    return { a: pair[0], b: pair[1] };
  }
  const word = (length: number) =>
    Array.from({ length }, () => alphabet[rng.int(0, alphabet.length - 1)] ?? 'a').join('');
  return { a: word(rng.int(3, 6)), b: word(rng.int(3, 6)) };
}

/** Row and column labels for an interval table: the position and the character sitting there. */
export const posLabels = (s: string): string[] => Array.from(s, (c, i) => `${i}${c}`);
