import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';
import { generateTreeInput, type TreeInput } from './input';

const VALUE_MAX = 99;
const VALUES_MAX = 12;

const targetField: InputField = {
  kind: 'int',
  key: 'target',
  label: 'Target sum',
  // Values inserted in sorted order make one long chain, so a root-to-leaf path can be the
  // whole tree: the widest target the generator can take off a real path is every value added
  // up. At 400 it generated sums its own field refused (seed 26 is the first).
  range: [1, VALUES_MAX * VALUE_MAX],
  default: 120,
};

export interface PathSumInput extends TreeInput {
  target: number;
}

export const pathSumSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values (insertion order)',
      size: { min: 1, max: VALUES_MAX, default: 7 },
      range: [1, VALUE_MAX],
      distinct: true,
    },
    targetField,
  ],
};

/** A plain binary tree, built the way the BST pages build one so the shapes are familiar. */
export interface RefNode {
  value: number;
  left: RefNode | null;
  right: RefNode | null;
}

export function referenceTree(values: readonly number[]): RefNode | null {
  let root: RefNode | null = null;
  for (const value of values) {
    const fresh: RefNode = { value, left: null, right: null };
    if (root === null) {
      root = fresh;
      continue;
    }
    let at = root;
    for (;;) {
      const side = value < at.value ? 'left' : 'right';
      const next = at[side];
      if (next === null) {
        at[side] = fresh;
        break;
      }
      at = next;
    }
  }
  return root;
}

/** Edges below a node, counted the textbook way: a single node is height 0, an empty tree −1. */
export function referenceHeight(node: RefNode | null): number {
  if (node === null) return -1;
  return 1 + Math.max(referenceHeight(node.left), referenceHeight(node.right));
}

export function referenceSize(node: RefNode | null): number {
  if (node === null) return 0;
  return 1 + referenceSize(node.left) + referenceSize(node.right);
}

/** Every root-to-leaf path, as the list of values along it. */
export function referencePaths(node: RefNode | null): number[][] {
  if (node === null) return [];
  if (node.left === null && node.right === null) return [[node.value]];
  return [...referencePaths(node.left), ...referencePaths(node.right)].map((path) => [
    node.value,
    ...path,
  ]);
}

/** The mirrored tree as a fresh structure, so nothing the page mutates can be mistaken for it. */
export function referenceMirror(node: RefNode | null): RefNode | null {
  if (node === null) return null;
  return {
    value: node.value,
    left: referenceMirror(node.right),
    right: referenceMirror(node.left),
  };
}

export function referenceInorder(node: RefNode | null): number[] {
  if (node === null) return [];
  return [...referenceInorder(node.left), node.value, ...referenceInorder(node.right)];
}

/** Preorder with a marker for every empty slot — the shape the serialise page writes. */
export function referenceSerialise(node: RefNode | null): string[] {
  if (node === null) return ['#'];
  return [String(node.value), ...referenceSerialise(node.left), ...referenceSerialise(node.right)];
}

/**
 * A target that a root-to-leaf path actually reaches about two thirds of the time. A page whose
 * default input never finds one only ever shows the failing half of the walk.
 */
export function generatePathSumInput(seed: number): PathSumInput {
  const rng = createRng(seed);
  const { values } = generateTreeInput(seed);
  const sums = referencePaths(referenceTree(values)).map((path) => path.reduce((a, b) => a + b, 0));
  const reachable = rng.next() < 0.67 && sums.length > 0;
  if (reachable) return { values, target: sums[rng.int(0, sums.length - 1)] ?? 1 };
  const taken = new Set(sums);
  let target = rng.int(1, 400);
  while (taken.has(target)) target = rng.int(1, 400);
  return { values, target };
}
