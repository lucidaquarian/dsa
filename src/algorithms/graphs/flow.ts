import { GraphTracer } from '@/engine/tracer';
import type { GraphSpec } from '@/engine/reducers/graph';

/**
 * The residual network the max-flow algorithms actually search.
 *
 * The canvas starts as the network itself, each arc labelled with the capacity it still
 * has spare. Sending flow along an arc takes that much off it and puts it on a partner
 * arc pointing the other way, which is drawn the moment it can carry something — so a
 * partner appearing is exactly the point at which an earlier decision becomes undoable.
 * Parallel edges between the same pair are summed, which is what a flow network means by
 * two pipes side by side.
 */
export interface Residual {
  tracer: GraphTracer;
  source: string;
  sink: string;
  /** Original capacity per arc; zero for a partner arc that only exists to undo flow. */
  capacity: Map<string, number>;
  /** Arc id for an ordered pair, or null when nothing runs that way yet. */
  arc(from: string, to: string): string | null;
  /** The ordered pair an arc joins. */
  ends(edgeId: string): { from: string; to: string } | null;
  /** Residual capacity left on an arc. */
  left(edgeId: string): number;
  /** Moves `amount` from an arc to its partner, drawing the partner if it is new. */
  push(from: string, to: string, amount: number): void;
}

export function buildResidual(spec: GraphSpec): Residual {
  const totals = new Map<string, number>();
  for (const e of spec.edges) {
    if (e.from === e.to) continue; // a self-loop can carry no flow anywhere
    const key = `${e.from}>${e.to}`;
    totals.set(key, (totals.get(key) ?? 0) + (spec.weighted ? (e.weight ?? 1) : 1));
  }
  const edges = [...totals].map(([key, weight]) => {
    const [from = '', to = ''] = key.split('>');
    return { from, to, weight };
  });
  const tracer = GraphTracer.fromSpec({ ...spec, directed: true, weighted: true, edges });
  const ids = tracer.ids();
  const index = new Map<string, string>();
  const ends = new Map<string, { from: string; to: string }>();
  for (const from of ids) {
    for (const { edgeId, to } of tracer.neighbors(from)) {
      index.set(`${from}>${to}`, edgeId);
      ends.set(edgeId, { from, to });
    }
  }
  const capacity = new Map<string, number>();
  for (const [key, weight] of totals) {
    const id = index.get(key);
    if (id !== undefined) capacity.set(id, weight);
  }
  const source = ids[0];
  const sink = ids[ids.length - 1];
  if (source === undefined || sink === undefined) {
    // Every page that builds a residual network opens by narrating its source's label, so a
    // network with no nodes threw `RangeError: Unknown node id: ` from inside the first
    // sentence — the `?? ''` fallbacks that used to stand here read as if an empty network were
    // handled, and nothing downstream handled it. A graph below a page's declared minimum is
    // now refused at both doors (`checkGraph` in engine/validate.ts), so what is left is a
    // developer calling `run` directly, who is better served by a sentence than by an invented
    // node id.
    throw new Error('A flow network needs at least one node.');
  }

  const arc = (from: string, to: string): string | null => index.get(`${from}>${to}`) ?? null;
  const left = (edgeId: string): number => tracer.weight(edgeId);
  let partners = 0;
  return {
    tracer,
    source,
    sink,
    capacity,
    arc,
    ends: (edgeId: string) => ends.get(edgeId) ?? null,
    left,
    push(from: string, to: string, amount: number): void {
      const forward = arc(from, to);
      if (forward === null) return;
      tracer.setEdgeWeight(forward, left(forward) - amount);
      const existing = arc(to, from);
      if (existing !== null) {
        tracer.setEdgeWeight(existing, left(existing) + amount);
        return;
      }
      const id = `p${String(partners++)}`;
      tracer.addEdge(id, to, from, amount);
      index.set(`${to}>${from}`, id);
      ends.set(id, { from: to, to: from });
      capacity.set(id, 0);
    },
  };
}

/** The arcs of a path given as node ids, as ordered pairs. */
export function pathArcs(path: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (a !== undefined && b !== undefined) out.push([a, b]);
  }
  return out;
}

/**
 * `flow / capacity` for every arc that started with capacity, for the summary table.
 * With two arcs between the same pair this is the net flow, which is what the residual
 * network tracks.
 */
export function flowTable(r: Residual): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, cap] of r.capacity) {
    if (cap === 0) continue;
    const edge = r.ends(id);
    if (edge === null) continue;
    const name = `${r.tracer.label(edge.from)}→${r.tracer.label(edge.to)}`;
    // Clamped at zero. Real arcs in both directions between one pair share a residual number,
    // so `cap - left` is the NET flow and one side of such a pair reads negative: the table
    // showed `-1/1`, a negative flow over a positive capacity. The flow is on the side whose
    // net is positive, and an augmenting-path flow never has both sides carrying at once.
    out[name] = `${String(Math.max(0, cap - r.left(id)))}/${String(cap)}`;
  }
  return out;
}

/** Total flow leaving the source: what it sent minus anything sent back. */
export function flowValue(r: Residual): number {
  let total = 0;
  for (const [id, cap] of r.capacity) {
    const edge = r.ends(id);
    if (edge === null) continue;
    if (edge.from === r.source) total += cap - r.left(id);
  }
  return total;
}
