import type { GraphTracer } from '@/engine/tracer';

export interface Sides {
  left: string[];
  right: string[];
}

/**
 * The two sides of a bipartite graph, found by two-colouring rather than by trusting the
 * order the generator produced them in — so a graph drawn in the editor works too. Null
 * when the graph has an odd cycle and therefore has no sides at all.
 *
 * Isolated nodes land on the left, which costs nothing: they match with nothing either way.
 */
export function sidesOf(t: GraphTracer): Sides | null {
  const side = new Map<string, 0 | 1>();
  for (const start of t.ids()) {
    if (side.has(start)) continue;
    side.set(start, 0);
    const queue = [start];
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      const here = side.get(u) ?? 0;
      for (const { to: v } of t.neighbors(u)) {
        const there = side.get(v);
        if (there === undefined) {
          side.set(v, here === 0 ? 1 : 0);
          queue.push(v);
        } else if (there === here) {
          return null;
        }
      }
    }
  }
  return {
    left: t.ids().filter((id) => side.get(id) === 0),
    right: t.ids().filter((id) => side.get(id) === 1),
  };
}

/** Matched pairs as `left→right` labels, for the summary panel. */
export function pairLabels(t: GraphTracer, match: Map<string, string>): string[] {
  return [...match].map(([right, left]) => `${t.label(left)}–${t.label(right)}`).sort();
}

/** Tracer edge ids for the matched pairs, for highlighting. */
export function matchEdges(t: GraphTracer, match: Map<string, string>): string[] {
  const ids: string[] = [];
  for (const [right, left] of match) {
    const id = t.edgeBetween(left, right) ?? t.edgeBetween(right, left);
    if (id !== null) ids.push(id);
  }
  return ids;
}
