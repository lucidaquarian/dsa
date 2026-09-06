import type { InputSchema } from '@/engine/registry';

export interface HanoiInput {
  discs: number;
}

export const PEGS = ['A', 'B', 'C'] as const;
export type Peg = 0 | 1 | 2;

export const hanoiSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'discs', label: 'Discs', range: [3, 6], default: 4 }],
};

export function discCount(input: HanoiInput): number {
  const n = Math.round(input.discs);
  return Number.isFinite(n) ? Math.min(6, Math.max(1, n)) : 4;
}

/**
 * Three or four discs. Five and six stay available in the panel and out of the generated input:
 * six is sixty-three moves, and the page loads at a random seed, so every seed has to be watchable.
 */
export function generateHanoi(seed: number): HanoiInput {
  return { discs: 3 + (seed % 2) };
}

/** The moves a correct solver makes, from the definition, as (disc, from, to) triples. */
export function optimalMoves(n: number): { disc: number; from: Peg; to: Peg }[] {
  const out: { disc: number; from: Peg; to: Peg }[] = [];
  const go = (k: number, from: Peg, to: Peg, via: Peg): void => {
    if (k === 0) return;
    go(k - 1, from, via, to);
    out.push({ disc: k, from, to });
    go(k - 1, via, to, from);
  };
  go(n, 0, 2, 1);
  return out;
}
