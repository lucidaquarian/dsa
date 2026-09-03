import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface PatternInput {
  text: string;
  pattern: string;
}

export const MAX_TEXT = 28;
export const MAX_PATTERN = 8;

export function patternSchema(text: string, pattern: string): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'text', label: 'Text', maxLength: MAX_TEXT, default: text },
      {
        kind: 'string',
        key: 'pattern',
        label: 'Pattern',
        maxLength: MAX_PATTERN,
        default: pattern,
      },
    ],
  };
}

/** Trims to the field limits; an empty pattern is replaced by the first text character. */
export function cleanPattern(input: PatternInput): { text: string[]; pattern: string[] } {
  const text = Array.from(input.text).slice(0, MAX_TEXT);
  let pattern = Array.from(input.pattern).slice(0, MAX_PATTERN);
  if (pattern.length === 0 && text.length > 0) pattern = text.slice(0, 1);
  return { text, pattern };
}

const PAIRS: [string, string][] = [
  ['abracadabra', 'abra'],
  ['aaaaaaaaab', 'aaab'],
  ['the quick brown fox', 'brown'],
  ['abababcabababd', 'ababd'],
  ['mississippi', 'issi'],
  ['banana bandana', 'ana'],
  ['aabaacaadaabaaba', 'aaba'],
  ['hello world', 'xyz'],
];

/** Half the seeds use a classic pair; the rest are random strings over a small alphabet with the pattern cut from the text. */
export function generatePatternInput(seed: number): PatternInput {
  const rng = createRng(seed);
  if (rng.next() < 0.5) {
    const pair = PAIRS[rng.int(0, PAIRS.length - 1)] ?? ['abracadabra', 'abra'];
    return { text: pair[0], pattern: pair[1] };
  }
  const alphabet = 'ab';
  const text = Array.from({ length: rng.int(10, 20) }, () => alphabet[rng.int(0, 1)] ?? 'a').join(
    '',
  );
  const start = rng.int(0, text.length - 4);
  return { text, pattern: text.slice(start, start + rng.int(2, 4)) };
}
