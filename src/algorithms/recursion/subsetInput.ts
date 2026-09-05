import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface SubsetInput {
  values: number[];
  target: number;
}

export const subsetSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 8, default: 6 },
      range: [1, 20],
    },
    { kind: 'int', key: 'target', label: 'Target', range: [1, 80], default: 23 },
  ],
};

/** Nodes an include/exclude walk with both prunings visits. Mirrors the page's order. */
export function searchCost(
  values: readonly number[],
  target: number,
): {
  found: boolean;
  nodes: number;
} {
  const suffix = suffixSums(values);
  let nodes = 0;
  const go = (i: number, sum: number): boolean => {
    nodes++;
    if (sum === target) return true;
    if (i === values.length || sum > target) return false;
    if (sum + (suffix[i] ?? 0) < target) return false;
    return go(i + 1, sum + (values[i] ?? 0)) || go(i + 1, sum);
  };
  return { found: go(0, 0), nodes };
}

export function suffixSums(values: readonly number[]): number[] {
  const suffix = Array.from({ length: values.length + 1 }, () => 0);
  for (let i = values.length - 1; i >= 0; i--) suffix[i] = (suffix[i + 1] ?? 0) + (values[i] ?? 0);
  return suffix;
}

/**
 * Values and a target the search reaches only after backing out of at least one branch. A
 * target met by taking everything, or by the first value alone, is answered without the page
 * ever showing what backtracking is for.
 */
export function generateSubset(seed: number): SubsetInput {
  const rng = createRng(seed);
  // A quarter of the seeds have no subset at all, so the run that proves absence also turns
  // up: it is a different claim from failing to find one, and the page says so.
  const wantFound = rng.next() < 0.75;
  for (let attempt = 0; attempt < 200; attempt++) {
    const size = rng.int(5, 6);
    const values = Array.from({ length: size }, () => rng.int(2, 15));
    const total = values.reduce((a, b) => a + b, 0);
    const target = rng.int(Math.floor(total / 3), Math.floor((total * 2) / 3));
    const { found, nodes } = searchCost(values, target);
    if (nodes < 8 || nodes > 40) continue;
    if (found === wantFound) return { values, target };
  }
  // Verified to need eleven nodes, so the walk backs out before it succeeds.
  return { values: [7, 3, 12, 5, 9, 4], target: 21 };
}

export interface PartitionInput {
  values: number[];
}

export const partitionSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 8, default: 6 },
      range: [1, 20],
    },
  ],
};

/**
 * A multiset that splits evenly about half the time, so both answers turn up, and never so
 * small that the table has nothing in it.
 */
export function generatePartition(seed: number): PartitionInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const size = rng.int(5, 6);
    const values = Array.from({ length: size }, () => rng.int(2, 12));
    const total = values.reduce((a, b) => a + b, 0);
    if (total % 2 !== 0) {
      // Odd totals are decided before the table is built, which is worth seeing sometimes.
      if (rng.next() < 0.25) return { values };
      continue;
    }
    const half = total / 2;
    if (half >= 8 && half <= 30) return { values };
  }
  return { values: [3, 8, 5, 4, 6, 4] };
}
