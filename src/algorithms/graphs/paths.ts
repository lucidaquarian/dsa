import type { GraphTracer } from '@/engine/tracer';

/** Node and edge ids along the parent chain from the start to `target`. */
export function reconstruct(
  parentEdge: Map<string, string>,
  parentNode: Map<string, string>,
  start: string,
  target: string,
): { nodes: string[]; edges: string[] } | null {
  const nodes: string[] = [];
  const edges: string[] = [];
  let x: string | undefined = target;
  const seen = new Set<string>();
  while (x !== undefined && !seen.has(x)) {
    seen.add(x);
    nodes.unshift(x);
    if (x === start) return { nodes, edges };
    const e = parentEdge.get(x);
    if (e !== undefined) edges.unshift(e);
    x = parentNode.get(x);
  }
  return null;
}

/** Highlights the shortest-path tree so far (parent edges) in the path colour. */
export function showTree(t: GraphTracer, parentEdge: Map<string, string>): void {
  t.highlightEdge([...parentEdge.values()], 'path');
}

/** Distance table for the auxiliary panel, by node label. */
export function distanceTable(
  t: GraphTracer,
  dist: Map<string, number>,
): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const id of t.ids()) {
    const d = dist.get(id);
    out[t.label(id)] = d ?? '∞';
  }
  return out;
}

/** Marks the final start → target path, or narrates that none exists. */
export function finishWithPath(
  t: GraphTracer,
  line: number,
  parentEdge: Map<string, string>,
  parentNode: Map<string, string>,
  start: string,
  target: string,
  dist: Map<string, number>,
): void {
  const path = reconstruct(parentEdge, parentNode, start, target);
  if (path && dist.has(target)) {
    t.line(line)
      .say(
        `Shortest path ${t.label(start)} → ${t.label(target)} costs ${dist.get(target)}: ${path.nodes.map((id) => t.label(id)).join(' → ')}.`,
      )
      .highlightEdge(path.edges, 'found');
    t.highlightNode(path.nodes, 'found');
  } else {
    t.line(line)
      .say(`${t.label(target)} is not reachable from ${t.label(start)}.`)
      .highlightNode([target], 'error');
  }
  t.auxiliary('path', 'array', path ? path.nodes.map((id) => t.label(id)) : []);
}
