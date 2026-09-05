import type { GraphSpec } from '@/engine/reducers/graph';

/**
 * Shared shape helpers for the tree pages that draw on the graph renderer.
 *
 * The tree renderer is strictly binary, so a general tree has to be drawn as a graph — and a
 * graph laid out by force lands its nodes wherever the simulation settles, which hides the very
 * thing a decomposition page is about. Giving every node a position turns the force layout off,
 * so these helpers root the tree and place it: depth downwards, leaves spread left to right.
 */

/** A tree rooted at one node: who is above whom, and in what order to walk it. */
export interface Rooted {
  root: string;
  /** Every node but the root; the root has no entry. */
  parent: Map<string, string>;
  children: Map<string, string[]>;
  depth: Map<string, number>;
  /** Breadth-first, so a parent is always settled before any of its children. */
  order: string[];
}

/** Undirected neighbour lists, in the order the edges appear in the spec. */
export function adjacency(spec: GraphSpec): Map<string, string[]> {
  const adj = new Map<string, string[]>(spec.nodes.map((n) => [n.id, []]));
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    adj.get(e.from)?.push(e.to);
    adj.get(e.to)?.push(e.from);
  }
  return adj;
}

/** Roots the tree at `root`, breadth-first. Nodes in no component of the root are left out. */
export function rootAt(spec: GraphSpec, root: string): Rooted {
  const adj = adjacency(spec);
  const parent = new Map<string, string>();
  const children = new Map<string, string[]>(spec.nodes.map((n) => [n.id, []]));
  const depth = new Map<string, number>([[root, 0]]);
  const order: string[] = [root];
  for (const u of order) {
    for (const v of adj.get(u) ?? []) {
      if (depth.has(v)) continue;
      parent.set(v, u);
      depth.set(v, (depth.get(u) ?? 0) + 1);
      children.get(u)?.push(v);
      order.push(v);
    }
  }
  return { root, parent, children, depth, order };
}

/** Deepest-first, so a node is only reached once every one of its children has been. */
export function postOrder(rooted: Rooted): string[] {
  return [...rooted.order].reverse();
}

/**
 * Leaves take consecutive slots left to right; a parent sits above the middle of its children.
 * Walking depth-first is what keeps a subtree's slots contiguous, so subtrees cannot interleave
 * and no two edges cross.
 */
function assignSlots(rooted: Rooted, at: string, from: number, slot: Map<string, number>): number {
  const kids = rooted.children.get(at) ?? [];
  if (kids.length === 0) {
    slot.set(at, from);
    return from + 1;
  }
  let next = from;
  for (const child of kids) next = assignSlots(rooted, child, next, slot);
  slot.set(at, kids.reduce((sum, c) => sum + (slot.get(c) ?? 0), 0) / kids.length);
  return next;
}

/**
 * The same spec with a position on every node, which switches the renderer's force layout off.
 * Depth sets y; x comes from the leaf slots below the node, so the drawing reads as the tree it is.
 */
export function withTreeLayout(spec: GraphSpec): GraphSpec {
  const first = spec.nodes[0];
  if (first === undefined) return spec;
  const rooted = rootAt(spec, first.id);
  const slot = new Map<string, number>();
  let next = assignSlots(rooted, rooted.root, 0, slot);
  // A spec that is not one connected tree still has to be drawn, so strays go on the far right.
  for (const node of spec.nodes) {
    if (slot.has(node.id)) continue;
    slot.set(node.id, next);
    next += 1;
  }
  const columns = Math.max(1, next);
  const deepest = Math.max(1, ...[...rooted.depth.values()]);
  return {
    ...spec,
    nodes: spec.nodes.map((node) => ({
      ...node,
      pos: {
        x: 0.08 + (((slot.get(node.id) ?? 0) + 0.5) * 0.84) / columns,
        y: 0.1 + ((rooted.depth.get(node.id) ?? 0) * 0.8) / deepest,
      },
    })),
  };
}

/** Subtree sizes over a rooted tree: one node plus everything below it. */
export function subtreeSizes(rooted: Rooted): Map<string, number> {
  const size = new Map<string, number>();
  for (const v of postOrder(rooted)) {
    let total = 1;
    for (const c of rooted.children.get(v) ?? []) total += size.get(c) ?? 0;
    size.set(v, total);
  }
  return size;
}
