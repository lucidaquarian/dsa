import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';

export interface TrieInput {
  /** The dictionary, separated by commas or spaces. */
  words: string;
  /** Looked up as a whole word. */
  word: string;
  /** Looked up as a prefix, and used as the root of the autocomplete. */
  prefix: string;
  /** Deleted from the trie once the searches are done. */
  remove: string;
}

/** The compressed trie takes the same dictionary and two queries against the merged labels. */
export interface RadixInput {
  words: string;
  /** Looked up as a whole word, matching one label at a time. */
  word: string;
  /** A query that stops part way through a label, which is a miss however it looks. */
  stub: string;
}

export const MAX_WORDS = 6;
export const MAX_WORD_LENGTH = 5;

const wordsField = (words: string): InputField => ({
  kind: 'string',
  key: 'words',
  label: 'Words, separated by commas',
  maxLength: 36,
  default: words,
});

export function trieSchema(
  words: string,
  word: string,
  prefix: string,
  remove: string,
): InputSchema {
  return {
    fields: [
      wordsField(words),
      { kind: 'string', key: 'word', label: 'Whole-word search', maxLength: 8, default: word },
      { kind: 'string', key: 'prefix', label: 'Prefix search', maxLength: 8, default: prefix },
      { kind: 'string', key: 'remove', label: 'Word to delete', maxLength: 8, default: remove },
    ],
  };
}

export function radixSchema(words: string, word: string, stub: string): InputSchema {
  return {
    fields: [
      wordsField(words),
      { kind: 'string', key: 'word', label: 'Whole-word search', maxLength: 8, default: word },
      {
        kind: 'string',
        key: 'stub',
        label: 'Search ending mid-label',
        maxLength: 8,
        default: stub,
      },
    ],
  };
}

/** Lower-cased letters only, so every node holds one drawable character. */
function letters(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z]/g, '');
}

/** Splits the field, trims each entry to what a node can draw, and drops duplicates. */
export function cleanWords(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[,\s]+/)) {
    const word = letters(part).slice(0, MAX_WORD_LENGTH);
    if (word.length > 0) seen.add(word);
    if (seen.size >= MAX_WORDS) break;
  }
  return [...seen];
}

/** A query is cleaned the same way, so it can only ask about paths the trie could hold. */
export function cleanQuery(raw: string): string {
  return letters(raw).slice(0, MAX_WORD_LENGTH + 1);
}

/**
 * Dictionaries with heavy prefix sharing, paired with queries that land on all three outcomes a
 * trie distinguishes: a whole word, a path that exists but ends no word, and a path that runs out
 * part way. A set with no shared prefixes would draw a fan of separate branches and show nothing.
 */
const CASES: [string, string, string, string][] = [
  ['car,card,care,cat,dog,do', 'car', 'car', 'card'],
  ['cat,card,care,dog,do,doe', 'car', 'car', 'care'],
  ['to,tea,ted,ten,inn,in', 'tea', 'te', 'inn'],
  ['bat,bath,bad,bag,ban', 'bat', 'ba', 'bat'],
  ['ant,and,ape,apt,arc', 'app', 'ap', 'arc'],
  ['sun,sung,sunk,sum,sit', 'sun', 'sun', 'sun'],
  ['hi,his,hit,her,here', 'he', 'h', 'here'],
  ['low,lot,lots,log,lo', 'lots', 'lo', 'lots'],
];

export function generateTrieInput(seed: number): TrieInput {
  const rng = createRng(seed);
  const pick = CASES[rng.int(0, CASES.length - 1)] ?? CASES[0];
  return {
    words: pick?.[0] ?? 'car,card,care,cat,dog,do',
    word: pick?.[1] ?? 'car',
    prefix: pick?.[2] ?? 'car',
    remove: pick?.[3] ?? 'card',
  };
}

/**
 * Dictionaries whose branches run for several characters without deciding anything, which is
 * where compression pays. Each carries a word to find and a query that stops inside a label:
 * that second one is the case a whole-label match has to reject and a plain trie never meets.
 */
const RADIX_CASES: [string, string, string][] = [
  ['roman,romul,ruben,ruber', 'ruber', 'rub'],
  ['water,wave,wax', 'wave', 'wat'],
  ['test,tea,ten,teen', 'teen', 'tee'],
  ['apple,apply,apt', 'apply', 'app'],
  ['do,dog,doge,dot,dove', 'doge', 'dov'],
  ['in,inn,inner', 'inn', 'inne'],
  ['card,cards,cat,cot', 'cards', 'car'],
  ['flap,flat,flint', 'flint', 'fli'],
];

export function generateRadixInput(seed: number): RadixInput {
  const rng = createRng(seed);
  const pick = RADIX_CASES[rng.int(0, RADIX_CASES.length - 1)] ?? RADIX_CASES[0];
  return {
    words: pick?.[0] ?? 'water,wave,wax',
    word: pick?.[1] ?? 'wave',
    stub: pick?.[2] ?? 'wat',
  };
}
