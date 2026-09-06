import type { InputSchema } from '@/engine/registry';

/** A complete binary search tree of fifteen nodes, addressed as a heap: children of i are 2i, 2i+1. */
export const NODES = 15;
export const HEIGHT = 4;

export interface LayoutInput {
  key: number;
  block: number;
}

export const layoutSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'key', label: 'Key to search for', range: [1, NODES], default: 11 },
    { kind: 'int', key: 'block', label: 'Cells per cache block', range: [2, 5], default: 4 },
  ],
};

export function keyOf(input: LayoutInput): number {
  const k = Math.round(input.key);
  return Number.isFinite(k) ? Math.min(NODES, Math.max(1, k)) : 11;
}

export function blockOf(input: LayoutInput): number {
  const b = Math.round(input.block);
  return Number.isFinite(b) ? Math.min(5, Math.max(2, b)) : 4;
}

/** In-order rank of a heap-indexed node: the key it holds, so the tree is a search tree. */
export function keyAt(node: number): number {
  const order = inOrder(1);
  return order.indexOf(node) + 1;
}

export function inOrder(node: number): number[] {
  if (node > NODES) return [];
  return [...inOrder(node * 2), node, ...inOrder(node * 2 + 1)];
}

export const levelOrder = (): number[] => Array.from({ length: NODES }, (_, i) => i + 1);

/**
 * The van Emde Boas layout: cut the tree in half by height, store the top half contiguously, then
 * each bottom subtree contiguously after it, recursively. It names no block size and beats every
 * layout that does, for every block size at once, which is what "cache-oblivious" means.
 */
export function vebOrder(node = 1, height = HEIGHT): number[] {
  if (height <= 1) return node <= NODES ? [node] : [];
  const top = Math.ceil(height / 2);
  const bottom = height - top;
  const out = vebOrder(node, top);
  for (const leaf of subtreeRoots(node, top)) out.push(...vebOrder(leaf, bottom));
  return out;
}

/** The roots of the subtrees hanging below a top part of the given height. */
function subtreeRoots(node: number, height: number): number[] {
  if (height <= 0) return [node];
  return [...subtreeRoots(node * 2, height - 1), ...subtreeRoots(node * 2 + 1, height - 1)];
}

/** Root to leaf, by comparing the searched key with each node's key. */
export function searchPath(key: number): number[] {
  const path: number[] = [];
  let at = 1;
  while (at <= NODES) {
    path.push(at);
    if (keyAt(at) === key) break;
    at = key < keyAt(at) ? at * 2 : at * 2 + 1;
  }
  return path;
}

/** Distinct blocks of `block` consecutive slots that a search has to fetch under a layout. */
export function blocksTouched(
  layout: readonly number[],
  path: readonly number[],
  block: number,
): number[] {
  const blocks = new Set<number>();
  for (const node of path) {
    const slot = layout.indexOf(node);
    if (slot >= 0) blocks.add(Math.floor(slot / block));
  }
  return [...blocks].sort((a, b) => a - b);
}

export const LAYOUTS = ['BFS', 'DFS', 'vEB'] as const;

export function layoutFor(name: (typeof LAYOUTS)[number]): number[] {
  if (name === 'BFS') return levelOrder();
  if (name === 'DFS') return inOrder(1);
  return vebOrder();
}

/**
 * A key and a block size where the van Emde Boas layout is strictly better than at least one of
 * the other two and no worse than either. Keys where all three agree are common and show nothing:
 * the point of the page is a difference, and at fifteen nodes the difference is one block or none.
 */
export function generateLayout(seed: number): LayoutInput {
  const block = 2 + (seed % 4);
  const winners: number[] = [];
  for (let key = 1; key <= NODES; key++) {
    const path = searchPath(key);
    // A key held high in the tree is found in one or two steps and crosses no block boundary at
    // all, which compares three layouts on a walk too short to tell them apart.
    if (path.length !== HEIGHT) continue;
    const counts = LAYOUTS.map((name) => blocksTouched(layoutFor(name), path, block).length);
    const [bfs = 0, dfs = 0, veb = 0] = counts;
    if (veb <= bfs && veb <= dfs && (veb < bfs || veb < dfs)) winners.push(key);
  }
  const key = winners[Math.floor(seed / 4) % Math.max(1, winners.length)] ?? 13;
  return { key, block };
}
