import type { GraphSpec } from '@/engine/reducers/graph';
import { Dsu } from './mstShared';

export interface SpecEdge {
  id: string;
  from: string;
  to: string;
  weight: number;
}

/** The spec's edges with the ids `GraphTracer.fromSpec` will give them. */
export function specEdges(spec: GraphSpec): SpecEdge[] {
  return spec.edges.map((e, i) => ({
    id: `e${String(i)}`,
    from: e.from,
    to: e.to,
    weight: e.weight ?? 1,
  }));
}

/** Cheapest first, ties by the order the edges are listed — the order the page walks them in. */
export function byWeightThenIndex(a: SpecEdge, b: SpecEdge): number {
  return a.weight - b.weight || Number(a.id.slice(1)) - Number(b.id.slice(1));
}

/** Kruskal's spanning tree as a set of edge ids. */
export function kruskalTree(spec: GraphSpec): string[] {
  const dsu = new Dsu(spec.nodes.map((n) => n.id));
  const chosen: string[] = [];
  for (const e of [...specEdges(spec)].sort(byWeightThenIndex)) {
    if (dsu.union(e.from, e.to)) chosen.push(e.id);
  }
  return chosen;
}

/**
 * A depth-first spanning tree. It spans, and it usually is not minimum, which is what makes it
 * worth checking: a verifier fed only correct answers never shows what a failure looks like.
 */
export function dfsTree(spec: GraphSpec): string[] {
  const edges = specEdges(spec);
  const out = new Map<string, SpecEdge[]>();
  for (const e of edges) {
    out.set(e.from, [...(out.get(e.from) ?? []), e]);
    out.set(e.to, [...(out.get(e.to) ?? []), e]);
  }
  const seen = new Set<string>();
  const chosen: string[] = [];
  const visit = (id: string): void => {
    seen.add(id);
    for (const e of out.get(id) ?? []) {
      const other = e.from === id ? e.to : e.from;
      if (seen.has(other)) continue;
      chosen.push(e.id);
      visit(other);
    }
  };
  for (const node of spec.nodes) if (!seen.has(node.id)) visit(node.id);
  return chosen;
}

export interface TreePath {
  /** Edge ids along the path, in order from `from` to `to`. */
  edges: string[];
  /** Node ids along the path. */
  nodes: string[];
  /** The heaviest edge on it — the one a cheaper edge would replace. */
  heaviest: SpecEdge;
}

/** The unique path between two nodes of a spanning tree, and the heaviest edge on it. */
export function treePath(
  spec: GraphSpec,
  tree: readonly string[],
  from: string,
  to: string,
): TreePath | null {
  const inTree = new Set(tree);
  const edges = specEdges(spec).filter((e) => inTree.has(e.id));
  const adj = new Map<string, SpecEdge[]>();
  for (const e of edges) {
    adj.set(e.from, [...(adj.get(e.from) ?? []), e]);
    adj.set(e.to, [...(adj.get(e.to) ?? []), e]);
  }
  const parentEdge = new Map<string, SpecEdge>();
  const seen = new Set<string>([from]);
  const stack = [from];
  while (stack.length > 0) {
    const at = stack.pop();
    if (at === undefined) break;
    if (at === to) break;
    for (const e of adj.get(at) ?? []) {
      const other = e.from === at ? e.to : e.from;
      if (seen.has(other)) continue;
      seen.add(other);
      parentEdge.set(other, e);
      stack.push(other);
    }
  }
  if (!seen.has(to)) return null;
  const pathEdges: SpecEdge[] = [];
  const nodes: string[] = [to];
  let cursor = to;
  while (cursor !== from) {
    const e = parentEdge.get(cursor);
    if (!e) return null;
    pathEdges.unshift(e);
    cursor = e.from === cursor ? e.to : e.from;
    nodes.unshift(cursor);
  }
  let heaviest = pathEdges[0];
  for (const e of pathEdges) if (heaviest && e.weight > heaviest.weight) heaviest = e;
  if (!heaviest) return null;
  return { edges: pathEdges.map((e) => e.id), nodes, heaviest };
}

export const totalWeight = (spec: GraphSpec, tree: readonly string[]): number => {
  const inTree = new Set(tree);
  return specEdges(spec)
    .filter((e) => inTree.has(e.id))
    .reduce((sum, e) => sum + e.weight, 0);
};
