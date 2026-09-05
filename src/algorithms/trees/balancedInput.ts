import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';
import { generateTreeInput } from './input';
import { referenceHeight, referenceTree, type RefNode } from './shapeInput';

const RANGE: [number, number] = [1, 99];
const SIZE = { min: 1, max: 10, default: 7 };

const keysField: InputField = {
  kind: 'intArray',
  key: 'values',
  label: 'Keys (insertion order)',
  size: SIZE,
  range: RANGE,
  distinct: true,
};

export interface RedBlackInput {
  values: number[];
  /** How many of the inserted keys to delete afterwards, taken in insertion order. */
  deletions: number;
}
export interface SplayInput {
  values: number[];
  key: number;
}
export interface TreapInput {
  values: number[];
  prioritySeed: number;
}

export const redBlackSchema: InputSchema = {
  fields: [
    keysField,
    {
      kind: 'int',
      key: 'deletions',
      label: 'Then delete (first k keys)',
      range: [0, 4],
      default: 2,
    },
  ],
};

export const splaySchema: InputSchema = {
  fields: [
    keysField,
    { kind: 'int', key: 'key', label: 'Key to access twice', range: RANGE, default: 42 },
  ],
};

export const treapSchema: InputSchema = {
  fields: [
    keysField,
    { kind: 'int', key: 'prioritySeed', label: 'Priority seed', range: [1, 999], default: 7 },
  ],
};

export function generateRedBlackInput(seed: number): RedBlackInput {
  const { values } = generateTreeInput(seed);
  const rng = createRng(seed ^ 0x5b1);
  return { values, deletions: Math.min(values.length, rng.int(1, 2) + 1) };
}

/** Depth of every key in the plain BST the keys build, so a page can pick the deepest one. */
function depths(
  node: RefNode | null,
  depth = 1,
  out = new Map<number, number>(),
): Map<number, number> {
  if (node === null) return out;
  out.set(node.value, depth);
  depths(node.left, depth + 1, out);
  depths(node.right, depth + 1, out);
  return out;
}

/**
 * The deepest key, so the first access has something to climb and the contrast with the
 * second access is visible. Ties go to the smallest key, which keeps the choice stable.
 */
export function deepestKey(values: readonly number[]): number {
  let best = values[0] ?? 1;
  let bestDepth = 0;
  for (const [key, depth] of depths(referenceTree(values))) {
    if (depth > bestDepth || (depth === bestDepth && key < best)) {
      best = key;
      bestDepth = depth;
    }
  }
  return best;
}

export function generateSplayInput(seed: number): SplayInput {
  const { values } = generateTreeInput(seed);
  return { values, key: deepestKey(values) };
}

/**
 * A priority seed whose treap comes out reasonably shallow. Random priorities occasionally
 * land in sorted order, and a page arguing that random priorities give a shallow tree should
 * not open on the one draw in a hundred that gives a chain. The search is deterministic.
 */
export function generateTreapInput(seed: number): TreapInput {
  const { values } = generateTreeInput(seed);
  const rng = createRng(seed ^ 0x7ea9);
  const limit = Math.ceil(Math.log2(values.length + 1)) + 1;
  let first = 1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const prioritySeed = rng.int(1, 999);
    if (attempt === 0) first = prioritySeed;
    if (referenceHeight(referenceTreap(values, prioritySeed)) + 1 <= limit) {
      return { values, prioritySeed };
    }
  }
  return { values, prioritySeed: first };
}

/**
 * One priority per key, drawn from a generator seeded by the key itself, redrawn on a
 * collision so no two keys tie. Walking the keys in sorted order rather than insertion
 * order is what makes the map — and so the tree — independent of the insertion order.
 */
export function priorities(values: readonly number[], seed: number): Map<number, number> {
  const out = new Map<number, number>();
  const taken = new Set<number>();
  for (const key of [...new Set(values)].sort((a, b) => a - b)) {
    const rng = createRng((Math.imul(seed, 2654435761) ^ Math.imul(key, 40503)) >>> 0);
    let p = rng.int(1, 99);
    while (taken.has(p)) p = rng.int(1, 99);
    taken.add(p);
    out.set(key, p);
  }
  return out;
}

/**
 * Independent reference for the treap: a treap over a key set is exactly the plain BST you
 * get by inserting those keys in order of decreasing priority. Built with the shared BST
 * builder, so nothing the treap page does can be mistaken for it.
 */
export function referenceTreap(values: readonly number[], seed: number): RefNode | null {
  const p = priorities(values, seed);
  const keys = [...new Set(values)].sort((a, b) => (p.get(b) ?? 0) - (p.get(a) ?? 0));
  return referenceTree(keys);
}
