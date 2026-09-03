import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface KnapsackInput {
  weights: number[];
  values: number[];
  capacity: number;
}

export const knapsackSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'weights',
      label: 'Weights',
      size: { min: 1, max: 6, default: 4 },
      range: [1, 9],
    },
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 6, default: 4 },
      range: [1, 20],
    },
    { kind: 'int', key: 'capacity', label: 'Capacity', range: [1, 15], default: 10 },
  ],
};

export function generateKnapsack(seed: number): KnapsackInput {
  const rng = createRng(seed);
  const n = rng.int(3, 5);
  return {
    weights: Array.from({ length: n }, () => rng.int(1, 7)),
    values: Array.from({ length: n }, () => rng.int(2, 20)),
    capacity: rng.int(7, 12),
  };
}

/** Items as (weight, value) pairs, trimmed to the shorter of the two arrays. */
export function items(input: KnapsackInput): { w: number; v: number }[] {
  const n = Math.min(input.weights.length, input.values.length);
  return Array.from({ length: n }, (_, i) => ({
    w: input.weights[i] ?? 1,
    v: input.values[i] ?? 1,
  }));
}

/** A sentence for the narration when the two item lists differ in length and were trimmed. */
export function trimNote(input: KnapsackInput): string {
  const longer = Math.max(input.weights.length, input.values.length);
  const n = items(input).length;
  return longer > n
    ? ` The weight and value lists differ in length, so only the first ${n} pair${n === 1 ? '' : 's'} ${n === 1 ? 'is' : 'are'} used.`
    : '';
}

export interface TwoStringInput {
  a: string;
  b: string;
}

export function twoStringSchema(a: string, b: string, maxLength = 8): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'a', label: 'String a', maxLength, default: a },
      { kind: 'string', key: 'b', label: 'String b', maxLength, default: b },
    ],
  };
}

/** Strips whitespace and clamps to `max` characters so the table stays readable. */
export function cleanString(s: string, max = 8): string {
  return Array.from(s.replace(/\s+/g, '')).slice(0, max).join('');
}

/** A sentence for the narration when cleaning changed what the user typed. */
export function cleanNote(label: string, raw: string, cleaned: string): string {
  if (raw === cleaned) return '';
  const trimmed = Array.from(raw.replace(/\s+/g, '')).length > Array.from(cleaned).length;
  const spaced = /\s/.test(raw);
  const reasons = [spaced ? 'whitespace removed' : '', trimmed ? 'cut to 8 characters' : ''].filter(
    Boolean,
  );
  return ` ${label} was cleaned to "${cleaned}" (${reasons.join(', ')}).`;
}

const WORD_PAIRS: [string, string][] = [
  ['kitten', 'sitting'],
  ['sunday', 'saturday'],
  ['flaw', 'lawn'],
  ['horse', 'ros'],
  ['intent', 'execute'],
  ['ABCBDAB', 'BDCABA'],
  ['AGGTAB', 'GXTXAYB'],
  ['banana', 'bandana'],
];

export function generateTwoStrings(seed: number, alphabet = 'ABCD'): TwoStringInput {
  const rng = createRng(seed);
  if (rng.next() < 0.5) {
    const pair = WORD_PAIRS[rng.int(0, WORD_PAIRS.length - 1)] ?? ['kitten', 'sitting'];
    return { a: pair[0], b: pair[1] };
  }
  const word = () =>
    Array.from(
      { length: rng.int(3, 7) },
      () => alphabet[rng.int(0, alphabet.length - 1)] ?? 'A',
    ).join('');
  return { a: word(), b: word() };
}

/** Row or column labels for a string table: an empty-prefix marker followed by each character. */
export const charLabels = (s: string): string[] => ['∅', ...Array.from(s)];
