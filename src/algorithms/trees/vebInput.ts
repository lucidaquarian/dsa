import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/** A universe of sixteen, split into four clusters of four with a four-bit summary above them. */
export const UNIVERSE = 16;
export const SQRT_U = 4;
export const NONE = -1;

export interface VebInput {
  members: number[];
  query: number;
}

export const vebSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'members',
      label: `Members (0–${String(UNIVERSE - 1)})`,
      size: { min: 3, max: 8, default: 6 },
      range: [0, UNIVERSE - 1],
      distinct: true,
    },
    { kind: 'int', key: 'query', label: 'Successor of', range: [0, UNIVERSE - 2], default: 2 },
  ],
};

export function membersOf(input: VebInput): number[] {
  const raw = input.members
    .filter((v) => Number.isFinite(v))
    .map((v) => Math.min(UNIVERSE - 1, Math.max(0, Math.round(v))));
  return [...new Set(raw)].sort((a, b) => a - b);
}

export function queryOf(input: VebInput): number {
  const q = Math.round(input.query);
  return Number.isFinite(q) ? Math.min(UNIVERSE - 2, Math.max(0, q)) : 2;
}

/** The next member strictly above x, found by looking at every value in turn. */
export function scanSuccessor(members: readonly number[], x: number): number {
  for (let v = x + 1; v < UNIVERSE; v++) if (members.includes(v)) return v;
  return NONE;
}

/**
 * A set whose successor query has to leave the query's own cluster and consult the summary,
 * because a successor found next door shows only the easy half of the structure — and one whose
 * answer is not simply the next value, so the skipped empty clusters are visible.
 */
export function generateVeb(seed: number): VebInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 500; attempt++) {
    const size = rng.int(4, 6);
    const members = [...new Set(Array.from({ length: size }, () => rng.int(0, UNIVERSE - 1)))].sort(
      (a, b) => a - b,
    );
    if (members.length < 4) continue;
    const query = rng.int(0, UNIVERSE - 2);
    const answer = scanSuccessor(members, query);
    if (answer === NONE) continue;
    // The answer must be in a different cluster, and at least two places above the query.
    if (Math.floor(answer / SQRT_U) === Math.floor(query / SQRT_U)) continue;
    if (answer - query < 2) continue;
    return { members, query };
  }
  return { members: [1, 2, 6, 11, 13], query: 3 };
}
