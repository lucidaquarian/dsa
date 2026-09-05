import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface AhoInput {
  text: string;
  patterns: string;
}

export const MAX_AHO_TEXT = 20;
export const MAX_PATTERNS = 4;
export const MAX_PATTERN_LENGTH = 5;

export function ahoSchema(text: string, patterns: string): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'text', label: 'Text', maxLength: MAX_AHO_TEXT, default: text },
      {
        kind: 'string',
        key: 'patterns',
        label: 'Patterns, separated by commas',
        maxLength: 24,
        default: patterns,
      },
    ],
  };
}

/** Splits the comma-separated field, trims it to what the trie can draw, and drops duplicates. */
export function cleanPatterns(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[,\s]+/)) {
    const word = part.trim().slice(0, MAX_PATTERN_LENGTH);
    if (word.length > 0) seen.add(word);
    if (seen.size >= MAX_PATTERNS) break;
  }
  return [...seen];
}

/** Every occurrence of every pattern, found by matching each one separately. */
export function allMatches(
  text: string,
  patterns: readonly string[],
): { end: number; pattern: string }[] {
  const out: { end: number; pattern: string }[] = [];
  for (const pattern of patterns) {
    if (pattern.length === 0) continue;
    for (let s = 0; s + pattern.length <= text.length; s++) {
      let ok = true;
      for (let j = 0; j < pattern.length && ok; j++) ok = text[s + j] === pattern[j];
      if (ok) out.push({ end: s + pattern.length - 1, pattern });
    }
  }
  return out.sort((a, b) => a.end - b.end || a.pattern.localeCompare(b.pattern));
}

const CASES: [string, string][] = [
  // The textbook set: "he" ends inside "she", and "hers" shares its whole prefix with "he".
  ['ushers', 'he,she,his,hers'],
  ['abcabcab', 'abc,bca,cab'],
  ['bananas', 'ana,nas,ban'],
  ['aaaaab', 'aa,aaa,ab'],
  ['mississippi', 'iss,sip,ppi'],
  ['thethenthe', 'the,then,hen'],
];

/**
 * Pattern sets where one pattern ends inside another, which is the case a single trie walk has to
 * get right and a set of independent searches would find by brute force. A set with no shared
 * prefixes never exercises a failure link that points anywhere but the root.
 */
export function generateAhoInput(seed: number): AhoInput {
  const rng = createRng(seed);
  const pick = CASES[rng.int(0, CASES.length - 1)] ?? CASES[0];
  return {
    text: (pick?.[0] ?? 'ushers').slice(0, MAX_AHO_TEXT),
    patterns: pick?.[1] ?? 'he,she,his,hers',
  };
}
