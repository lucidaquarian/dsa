import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface KeysInput {
  keys: number[];
  m: number;
}

/**
 * The widest table the multiplication page draws. The division page wants a prime and stops at
 * 13; multiplication hashing wants a power of two and generates 16, which the clamp in
 * `cleanKeys` used to cut back to 13 — so that page animated a table of 13 slots while its own
 * Edit panel showed m = 16. A page's declared ceiling and the clamp its `run` applies have to
 * be the same number, so both are read off this one.
 */
export const M_LIMIT = 16;
const M_PRIME_LIMIT = 13;

export function keysSchema(defaultM = 7, maxM = M_PRIME_LIMIT): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'keys',
        label: 'Keys',
        size: { min: 1, max: 16, default: 9 },
        range: [0, 99],
        distinct: true,
      },
      { kind: 'int', key: 'm', label: 'Table size m', range: [2, maxM], default: defaultM },
    ],
  };
}

export function generateKeys(seed: number, m?: number): KeysInput {
  const rng = createRng(seed);
  const n = rng.int(6, 11);
  const keys = rng.shuffle(Array.from({ length: 100 }, (_, i) => i)).slice(0, n);
  return { keys, m: m ?? [7, 8, 10, 11, 13][rng.int(0, 4)] ?? 7 };
}

export interface WordsInput {
  words: string;
  m: number;
}

export const wordsSchema: InputSchema = {
  fields: [
    {
      kind: 'string',
      key: 'words',
      label: 'Words (comma separated)',
      maxLength: 80,
      default: 'apple, pear, plum, fig, lime, kiwi, date',
    },
    { kind: 'int', key: 'm', label: 'Table size m', range: [2, 13], default: 11 },
  ],
};

const WORDS = [
  'apple',
  'pear',
  'plum',
  'fig',
  'lime',
  'kiwi',
  'date',
  'mango',
  'grape',
  'peach',
  'melon',
  'lemon',
  'berry',
  'olive',
  'yam',
  'leek',
  'kale',
  'bean',
  'corn',
  'rice',
];

export function generateWords(seed: number): WordsInput {
  const rng = createRng(seed);
  const n = rng.int(5, 9);
  return { words: rng.shuffle(WORDS).slice(0, n).join(', '), m: [7, 11, 13][rng.int(0, 2)] ?? 11 };
}

/**
 * Splits on commas and whitespace, drops empties (and duplicates unless `unique` is false), and
 * keeps at most 16 words of 12 characters.
 */
export function parseWords(text: string, unique = true): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\s]+/)) {
    const w = Array.from(raw).slice(0, 12).join('');
    if (w.length === 0 || (unique && seen.has(w))) continue;
    seen.add(w);
    out.push(w);
    if (out.length === 16) break;
  }
  return out;
}

/** Keys deduplicated in order; the table size clamped to the schema range. */
export function cleanKeys(input: KeysInput, maxM = M_PRIME_LIMIT): KeysInput {
  return {
    keys: [...new Set(input.keys)],
    m: Math.max(2, Math.min(maxM, Math.floor(input.m))),
  };
}
