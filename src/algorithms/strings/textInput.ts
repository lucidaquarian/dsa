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
