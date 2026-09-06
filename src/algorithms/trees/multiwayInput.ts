import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';

/**
 * The shared model behind the 2-3, 2-3-4, B-tree and B+ tree pages: one multi-way search tree
 * with a configurable order, plus the insertion that splits a full node and pushes its middle
 * key upwards. The four pages differ only in the order they pick and in whether the separators
 * are copies (B+) or the keys themselves (everything else), so they share one implementation
 * and the trace hooks let each page narrate the same steps in its own words.
 */

const RANGE: [number, number] = [1, 99];

/** `btree` keeps every key where it is inserted; `bplus` keeps data in the leaves and copies separators up. */
export type MultiwayVariant = 'btree' | 'bplus';

export interface MultiwayNode {
  readonly id: number;
  keys: number[];
  /** Child node ids; empty exactly when this is a leaf. */
  children: number[];
  /** B+ only: the next leaf along the chain, or null at the end of it. */
  next: number | null;
}

export interface MultiwayTree {
  /** Maximum number of children. A node holds at most `order - 1` keys. */
  readonly order: number;
  readonly variant: MultiwayVariant;
  readonly nodes: Map<number, MultiwayNode>;
  root: number;
  nextId: number;
}

/** Array read that refuses to hand back `undefined` rather than letting it leak into the trace. */
function at<T>(items: readonly T[], index: number, what: string): T {
  const value = items[index];
  if (value === undefined) throw new RangeError(`${what}: index ${index} is out of range`);
  return value;
}

export function emptyTree(order: number, variant: MultiwayVariant): MultiwayTree {
  if (order < 3) throw new RangeError(`order ${order} is below the minimum of 3`);
  const nodes = new Map<number, MultiwayNode>();
  nodes.set(0, { id: 0, keys: [], children: [], next: null });
  return { order, variant, nodes, root: 0, nextId: 1 };
}

export function nodeOf(tree: MultiwayTree, id: number): MultiwayNode {
  const node = tree.nodes.get(id);
  if (node === undefined) throw new RangeError(`unknown node ${id}`);
  return node;
}

export const isLeaf = (node: MultiwayNode): boolean => node.children.length === 0;

/** Levels above the leaves. Leaves are 0, so a key's level only ever rises, and only when it is promoted. */
export function levelOf(tree: MultiwayTree, id: number): number {
  const node = nodeOf(tree, id);
  if (isLeaf(node)) return 0;
  return 1 + levelOf(tree, at(node.children, 0, 'children'));
}

/** Number of levels in the tree; 1 while the root is still a leaf. */
export const heightOf = (tree: MultiwayTree): number => levelOf(tree, tree.root) + 1;

/** Every node id, root first, parents before children. */
export function nodeIdsOf(tree: MultiwayTree): number[] {
  const out: number[] = [];
  const walk = (id: number): void => {
    out.push(id);
    for (const child of nodeOf(tree, id).children) walk(child);
  };
  walk(tree.root);
  return out;
}

/** Leaf node ids from left to right, taken from the tree rather than from the chain. */
export function leavesOf(tree: MultiwayTree): number[] {
  return nodeIdsOf(tree).filter((id) => isLeaf(nodeOf(tree, id)));
}

/** An in-order walk of the whole tree: keys of a B-tree, and separators then data for a B+ tree. */
export function inorderKeys(tree: MultiwayTree, id = tree.root): number[] {
  const node = nodeOf(tree, id);
  if (isLeaf(node)) return node.keys.slice();
  const out: number[] = [];
  node.keys.forEach((key, i) => {
    out.push(...inorderKeys(tree, at(node.children, i, 'children')));
    out.push(key);
  });
  out.push(...inorderKeys(tree, at(node.children, node.children.length - 1, 'children')));
  return out;
}

/** Every key held in a leaf, left to right. For a B+ tree this is the whole data set. */
export function leafKeys(tree: MultiwayTree): number[] {
  return leavesOf(tree).flatMap((id) => nodeOf(tree, id).keys);
}

/**
 * Which child covers `key`. A B-tree separator is itself a stored key, so an equal key stops
 * where it is; a B+ separator is a copy of the first key of the child to its right, so an equal
 * key must carry on into that child.
 */
export function childIndex(tree: MultiwayTree, node: MultiwayNode, key: number): number {
  let i = 0;
  while (i < node.keys.length) {
    const separator = at(node.keys, i, 'keys');
    if (tree.variant === 'bplus' ? key < separator : key <= separator) break;
    i += 1;
  }
  return i;
}

/** Where a split cuts a full node: the median for an internal node, the halfway key for a B+ leaf. */
export function splitAt(order: number, copied: boolean): number {
  return copied ? Math.floor(order / 2) : Math.floor((order - 1) / 2);
}

export interface SplitReport {
  /** The node that overflowed; it keeps its id and becomes the left half. */
  node: number;
  right: number;
  /** The key that goes up to the parent (or is copied there, for a B+ leaf). */
  median: number;
  parent: number | null;
  leaf: boolean;
  /** True when the median stays in the right half as well: a B+ leaf split. */
  copied: boolean;
  /** True when there was no parent, so the split built a new root and the tree got taller. */
  newRoot: boolean;
  level: number;
}

/**
 * Splits a full node in two and sends its middle key up. The node keeps its own id so the
 * drawing does not have to re-create the left half, and the caller learns from `newRoot`
 * whether this is the split that made the tree taller.
 */
export function splitNode(tree: MultiwayTree, id: number, parent: number | null): SplitReport {
  const node = nodeOf(tree, id);
  const leaf = isLeaf(node);
  const copied = tree.variant === 'bplus' && leaf;
  const cut = splitAt(tree.order, copied);
  const median = at(node.keys, cut, 'keys');
  const level = levelOf(tree, id);
  const right: MultiwayNode = {
    id: tree.nextId++,
    // A B+ leaf keeps the median as its own first key; everywhere else the median leaves.
    keys: node.keys.slice(copied ? cut : cut + 1),
    children: leaf ? [] : node.children.slice(cut + 1),
    next: node.next,
  };
  node.keys = node.keys.slice(0, cut);
  node.children = leaf ? [] : node.children.slice(0, cut + 1);
  if (copied) node.next = right.id;
  tree.nodes.set(right.id, right);
  if (parent === null) {
    const root: MultiwayNode = {
      id: tree.nextId++,
      keys: [median],
      children: [node.id, right.id],
      next: null,
    };
    tree.nodes.set(root.id, root);
    tree.root = root.id;
    return { node: id, right: right.id, median, parent, leaf, copied, newRoot: true, level };
  }
  const above = nodeOf(tree, parent);
  const slot = above.children.indexOf(id);
  if (slot < 0) throw new RangeError(`node ${id} is not a child of ${parent}`);
  above.keys.splice(slot, 0, median);
  above.children.splice(slot + 1, 0, right.id);
  return { node: id, right: right.id, median, parent, leaf, copied, newRoot: false, level };
}

/** Seams the pages narrate. Every one of them is a step the reader is meant to see. */
export interface InsertHooks {
  /** About to compare `key` against the keys of `node` and go into child `index`. */
  descend?(node: number, index: number): void;
  /** The leaf the descent landed in, before the key goes in. */
  arrive?(leaf: number): void;
  /** The key is in the leaf, which may now be one key over the limit. */
  placed?(leaf: number): void;
  /** `node` holds `order` keys, one too many. */
  overflow?(node: number): void;
  /** The split has happened and the tree is legal again. */
  split?(report: SplitReport): void;
}

/**
 * One insertion: walk down to a leaf, put the key in, then split upwards for as long as a node
 * is over the limit. The loop stops at the root, whose split is the only one that adds a level.
 */
export function insertKey(tree: MultiwayTree, key: number, hooks: InsertHooks = {}): void {
  const path: number[] = [];
  let cursor = tree.root;
  while (!isLeaf(nodeOf(tree, cursor))) {
    const index = childIndex(tree, nodeOf(tree, cursor), key);
    hooks.descend?.(cursor, index);
    path.push(cursor);
    cursor = at(nodeOf(tree, cursor).children, index, 'children');
  }
  hooks.arrive?.(cursor);
  const leaf = nodeOf(tree, cursor);
  const slot = leaf.keys.findIndex((k) => k > key);
  leaf.keys.splice(slot < 0 ? leaf.keys.length : slot, 0, key);
  hooks.placed?.(cursor);
  let over = cursor;
  while (nodeOf(tree, over).keys.length >= tree.order) {
    hooks.overflow?.(over);
    const parent = path.pop() ?? null;
    const report = splitNode(tree, over, parent);
    hooks.split?.(report);
    if (parent === null) break;
    over = parent;
  }
}

/** The tree the whole key list builds, with no narration: used to size the drawing before it starts. */
export function buildTree(
  values: readonly number[],
  order: number,
  variant: MultiwayVariant,
): MultiwayTree {
  const tree = emptyTree(order, variant);
  for (const key of unique(values)) insertKey(tree, key);
  return tree;
}

/** Insertion order with duplicates dropped: a search tree stores a key once. */
export function unique(values: readonly number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

// --- input --------------------------------------------------------------------------------

export interface MultiwayInput {
  values: number[];
}
export interface OrderedInput extends MultiwayInput {
  /** Select fields carry their option string, never the number behind it. */
  order: string;
}
export interface ScanInput extends OrderedInput {
  from: number;
  to: number;
}

const valuesField = (size: number): InputField => ({
  kind: 'intArray',
  key: 'values',
  label: 'Keys (insertion order)',
  size: { min: 1, max: 12, default: size },
  range: RANGE,
  distinct: true,
});

const orderField = (options: string[], fallback: string): InputField => ({
  kind: 'select',
  key: 'order',
  label: 'Order (maximum children)',
  options,
  default: fallback,
});

export const twoThreeSchema: InputSchema = { fields: [valuesField(9)] };
export const twoThreeFourSchema: InputSchema = { fields: [valuesField(10)] };
export const bTreeSchema: InputSchema = {
  fields: [
    valuesField(11),
    orderField(['4', '5', '6'], '5'),
    { kind: 'int', key: 'from', label: 'Range scan from', range: RANGE, default: 20 },
    { kind: 'int', key: 'to', label: 'Range scan to', range: RANGE, default: 70 },
  ],
};
export const bPlusSchema: InputSchema = {
  fields: [
    valuesField(11),
    orderField(['4', '5'], '4'),
    { kind: 'int', key: 'from', label: 'Range scan from', range: RANGE, default: 20 },
    { kind: 'int', key: 'to', label: 'Range scan to', range: RANGE, default: 70 },
  ],
};

/** The order a page should run at: the select's string if it is one of the options, else the default. */
export function readOrder(value: string, options: readonly string[], fallback: number): number {
  if (!options.includes(value)) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 3 ? parsed : fallback;
}

export function generateMultiwayInput(seed: number, size: number): MultiwayInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  return { values: rng.shuffle(pool).slice(0, size) };
}

/**
 * A scan window that provably crosses leaf boundaries: it starts at the first key of the second
 * leaf and ends at the last key of a leaf further along. A window inside a single leaf would
 * show a B+ tree never using the chain it exists for, which is the one answer that proves nothing.
 */
export function generateScanInput(
  seed: number,
  size: number,
  order: number,
  variant: MultiwayVariant,
): ScanInput {
  const { values } = generateMultiwayInput(seed, size);
  const tree = buildTree(values, order, variant);
  const leaves = leavesOf(tree).map((id) => nodeOf(tree, id).keys);
  const first = leaves.length > 1 ? at(leaves, 1, 'leaves') : at(leaves, 0, 'leaves');
  const lastIndex = Math.min(leaves.length - 1, 3);
  const last = at(leaves, lastIndex, 'leaves');
  return {
    values,
    order: String(order),
    from: at(first, 0, 'keys'),
    to: at(last, last.length - 1, 'keys'),
  };
}
