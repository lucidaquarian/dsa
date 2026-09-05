import type { GraphSpec } from '@/engine/reducers/graph';

export interface CallNode {
  id: string;
  label: string;
  depth: number;
  parent: string | null;
  /** Leaves are the calls that produce an output; internal calls only branch. */
  leaf: boolean;
}

/**
 * A recursion tree is n-ary — a permutation branches once per unused element — and the tree
 * renderer is strictly binary, so these pages draw the tree as a graph with fixed positions.
 * Leaves take evenly spaced columns in the order they are reached, every other call sits above
 * the middle of its children, and depth sets the row.
 */
export function layoutCalls(nodes: readonly CallNode[]): Map<string, { x: number; y: number }> {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parent === null) continue;
    const list = children.get(node.parent) ?? [];
    list.push(node.id);
    children.set(node.parent, list);
  }
  const leaves = nodes.filter((n) => (children.get(n.id) ?? []).length === 0);
  const columns = new Map<string, number>();
  leaves.forEach((leaf, i) => {
    columns.set(leaf.id, leaves.length === 1 ? 0.5 : (i + 0.5) / leaves.length);
  });
  // Parents after children, so a parent always sees its children's columns.
  for (const node of [...nodes].sort((a, b) => b.depth - a.depth)) {
    const kids = children.get(node.id) ?? [];
    if (kids.length === 0) continue;
    const total = kids.reduce((sum, id) => sum + (columns.get(id) ?? 0.5), 0);
    columns.set(node.id, total / kids.length);
  }
  const deepest = nodes.reduce((most, n) => Math.max(most, n.depth), 0);
  const rows = deepest + 1;
  const out = new Map<string, { x: number; y: number }>();
  for (const node of nodes) {
    out.set(node.id, {
      x: 0.06 + (columns.get(node.id) ?? 0.5) * 0.88,
      y: rows === 1 ? 0.5 : 0.08 + (node.depth / (rows - 1)) * 0.84,
    });
  }
  return out;
}

/** An empty directed graph: every node and edge is added as the walk reaches it. */
export const emptyTree: GraphSpec = { directed: true, weighted: false, nodes: [], edges: [] };
