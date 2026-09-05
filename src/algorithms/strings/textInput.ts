import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import { MAX_TEXT } from './input';

export interface TextInput {
  text: string;
}

/** A single-string field, for the pages that search a string against itself. */
export function textSchema(text: string, maxLength = MAX_TEXT): InputSchema {
  return {
    fields: [{ kind: 'string', key: 'text', label: 'Text', maxLength, default: text }],
  };
}

/** Expands around every centre - the quadratic reference the linear method has to agree with. */
export function longestPalindrome(text: string): string {
  let best = text.length > 0 ? text.slice(0, 1) : '';
  for (let centre = 0; centre < text.length; centre++) {
    for (const [from, to] of [
      [centre, centre],
      [centre, centre + 1],
    ]) {
      let i = from ?? 0;
      let j = to ?? 0;
      while (i >= 0 && j < text.length && text[i] === text[j]) {
        i--;
        j++;
      }
      if (j - i - 1 > best.length) best = text.slice(i + 1, j);
    }
  }
  return best;
}

const PALINDROMIC = [
  'abaxabaxabb',
  'forgeeksskeeg',
  'abacabadabacaba',
  'bananas',
  'aaaabaaa',
  'racecarxyz',
  'abcdedcbaz',
  'mississippi',
];

/**
 * Strings whose longest palindrome is neither the whole string nor a single character: both
 * extremes make the walk look trivial, and a one-character answer hides the mirror shortcut
 * entirely, since there is never a box to look inside.
 */
export function generatePalindromeInput(seed: number, maxLength = 16): TextInput {
  const rng = createRng(seed);
  if (rng.next() < 0.5) {
    const pick = PALINDROMIC[rng.int(0, PALINDROMIC.length - 1)] ?? 'abaxabaxabb';
    return { text: pick.slice(0, maxLength) };
  }
  const alphabet = 'abc';
  for (let attempt = 0; attempt < 200; attempt++) {
    const length = rng.int(9, Math.min(14, maxLength));
    const text = Array.from({ length }, () => alphabet[rng.int(0, 2)] ?? 'a').join('');
    const best = longestPalindrome(text).length;
    if (best >= 3 && best < text.length) return { text };
  }
  return { text: 'abaxabaxabb'.slice(0, maxLength) };
}

/** A separator that appears in neither string, so no prefix match can reach across it. */
export function separatorFor(...strings: string[]): string {
  const joined = strings.join('');
  return ['#', '$', '|', '~', '@', '!'].find((c) => !joined.includes(c)) ?? '#';
}

/** Twelve characters: enough suffixes to need several rounds, few enough to draw them all. */
export const MAX_SUFFIX_TEXT = 12;

export function suffixSchema(text: string): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'text', label: 'Text', maxLength: MAX_SUFFIX_TEXT, default: text },
    ],
  };
}

const REPEATERS = [
  'banana',
  'mississippi',
  'abracadabra',
  'aabaabaab',
  'abcabcabx',
  'stringstrin',
  'aaaaabaaaa',
  'ababababab',
];

/**
 * Text with a substring that really does repeat, and not the whole string: a text whose longest
 * repeat is a single character shows nothing, and one that repeats everywhere hides the walk.
 */
export function generateSuffixInput(seed: number): TextInput {
  const rng = createRng(seed);
  if (rng.next() < 0.6) {
    const pick = REPEATERS[rng.int(0, REPEATERS.length - 1)] ?? 'banana';
    return { text: pick.slice(0, MAX_SUFFIX_TEXT) };
  }
  const alphabet = 'abc';
  for (let attempt = 0; attempt < 200; attempt++) {
    const length = rng.int(8, MAX_SUFFIX_TEXT);
    const text = Array.from({ length }, () => alphabet[rng.int(0, 2)] ?? 'a').join('');
    const repeat = longestRepeated(text).length;
    if (repeat >= 2 && repeat < text.length - 1) return { text };
  }
  return { text: 'banana' };
}

/** The longest substring occurring at least twice, found by trying every pair of positions. */
export function longestRepeated(text: string): string {
  let best = '';
  for (let i = 0; i < text.length; i++)
    for (let j = i + 1; j < text.length; j++) {
      let length = 0;
      while (j + length < text.length && text[i + length] === text[j + length]) length++;
      if (length > best.length) best = text.slice(i, i + length);
    }
  return best;
}

export function palindromeCheckSchema(text: string): InputSchema {
  return {
    fields: [{ kind: 'string', key: 'text', label: 'Text', maxLength: MAX_TEXT, default: text }],
  };
}

const PHRASES: [string, boolean][] = [
  ['Was it a car or a cat I saw', true],
  ['No lemon, no melon', true],
  ["Madam, I'm Adam", true],
  ['Step on no pets', true],
  ['Never odd or even', true],
  ['A Toyota, a race, a fox', false],
  ['This is not one', false],
  ['Almost a palindrome', false],
  ['Race car, nearly', false],
  ['12 34 43 21', true],
];

/**
 * Half the seeds are palindromes and half are not, and every phrase carries punctuation, spaces or
 * capitals — the skipping and the case-folding are half the problem, and a bare lower-case word
 * would exercise neither.
 */
export function generatePalindromeCheckInput(seed: number): TextInput {
  const rng = createRng(seed);
  const wanted = rng.next() < 0.5;
  const matching = PHRASES.filter(([, isPal]) => isPal === wanted);
  const pick = matching[rng.int(0, matching.length - 1)] ?? PHRASES[0];
  return { text: (pick?.[0] ?? 'Never odd or even').slice(0, MAX_TEXT) };
}
