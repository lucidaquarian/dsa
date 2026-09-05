import { createRng, type Rng } from '@/engine/random';
import type { GraphSpec } from '@/engine/reducers/graph';

export type GraphKind =
  | 'connected'
  | 'dag'
  | 'bipartite'
  | 'grid'
  | 'complete'
  | 'cycle'
  | 'tree'
  | 'disconnected'
  | 'eulerian'
  | 'flow';

export interface GraphOptions {
  directed?: boolean;
  weighted?: boolean;
  /** Extra edges beyond a spanning structure, as a fraction of n (default 0.6). */
  density?: number;
  weightRange?: [number, number];
}

const LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const label = (i: number) => (i < 26 ? (LABELS[i] ?? String(i)) : `N${i}`);
const nodeList = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: label(i) }));

function weightOf(rng: Rng, o: GraphOptions): number | undefined {
  if (!o.weighted) return undefined;
  const [lo, hi] = o.weightRange ?? [1, 9];
  return rng.int(lo, hi);
}

function finish(spec: GraphSpec): GraphSpec {
  return spec;
}

/** Random connected graph: a random spanning tree plus extra edges, no duplicates or self-loops. */
export function connectedGraph(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  const rng = createRng(seed);
  const nodes = nodeList(n);
  const edges: GraphSpec['edges'] = [];
  const seen = new Set<string>();
  const key = (a: number, b: number) =>
    options.directed ? `${a}>${b}` : `${Math.min(a, b)}-${Math.max(a, b)}`;
  const add = (a: number, b: number) => {
    if (a === b || seen.has(key(a, b))) return false;
    seen.add(key(a, b));
    edges.push({ from: `n${a}`, to: `n${b}`, weight: weightOf(rng, options) });
    return true;
  };
  const order = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  for (let i = 1; i < n; i++) {
    const a = order[rng.int(0, i - 1)] ?? 0;
    const b = order[i] ?? i;
    if (options.directed && rng.next() < 0.5) add(b, a);
    else add(a, b);
  }
  const extra = Math.round((options.density ?? 0.6) * n);
  let attempts = 0;
  for (let k = 0; k < extra && attempts < extra * 20; attempts++) {
    if (add(rng.int(0, n - 1), rng.int(0, n - 1))) k++;
  }
  return finish({
    directed: options.directed ?? false,
    weighted: options.weighted ?? false,
    nodes,
    edges,
  });
}

/** Random DAG: edges only go from lower to higher position in a hidden random order. */
export function dag(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  const rng = createRng(seed);
  const nodes = nodeList(n);
  const order = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const rank = new Map(order.map((id, pos) => [id, pos] as const));
  const edges: GraphSpec['edges'] = [];
  const seen = new Set<string>();
  const add = (a: number, b: number) => {
    if ((rank.get(a) ?? 0) > (rank.get(b) ?? 0)) [a, b] = [b, a];
    if (a === b || seen.has(`${a}>${b}`)) return false;
    seen.add(`${a}>${b}`);
    edges.push({ from: `n${a}`, to: `n${b}`, weight: weightOf(rng, options) });
    return true;
  };
  for (let pos = 1; pos < n; pos++) add(order[rng.int(0, pos - 1)] ?? 0, order[pos] ?? pos);
  const extra = Math.round((options.density ?? 0.6) * n);
  let attempts = 0;
  for (let k = 0; k < extra && attempts < extra * 20; attempts++) {
    if (add(rng.int(0, n - 1), rng.int(0, n - 1))) k++;
  }
  return finish({ directed: true, weighted: options.weighted ?? false, nodes, edges });
}

/** Random bipartite graph with left part of size ceil(n/2); every node gets at least one edge. */
export function bipartite(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  const rng = createRng(seed);
  const left = Math.ceil(n / 2);
  const nodes = nodeList(n).map((node, i) => ({
    ...node,
    pos: {
      x: i < left ? 0.25 : 0.75,
      y: i < left ? (i + 0.5) / left : (i - left + 0.5) / (n - left),
    },
  }));
  const edges: GraphSpec['edges'] = [];
  if (n < 2) return finish({ directed: false, weighted: options.weighted ?? false, nodes, edges });
  const seen = new Set<string>();
  const add = (a: number, b: number) => {
    if (seen.has(`${a}-${b}`)) return false;
    seen.add(`${a}-${b}`);
    edges.push({ from: `n${a}`, to: `n${b}`, weight: weightOf(rng, options) });
    return true;
  };
  for (let a = 0; a < left; a++) add(a, rng.int(left, n - 1));
  for (let b = left; b < n; b++) add(rng.int(0, left - 1), b);
  const extra = Math.round((options.density ?? 0.6) * n);
  let attempts = 0;
  for (let k = 0; k < extra && attempts < extra * 20; attempts++) {
    if (add(rng.int(0, left - 1), rng.int(left, n - 1))) k++;
  }
  return finish({ directed: false, weighted: options.weighted ?? false, nodes, edges });
}

/** True when every cell in `present` can reach every other one through four-neighbour moves. */
function gridConnected(present: Set<string>, cells: readonly [number, number][]): boolean {
  const first = cells.find(([r, c]) => present.has(`r${r}c${c}`));
  if (!first) return true;
  const seen = new Set<string>([`r${first[0]}c${first[1]}`]);
  const stack: [number, number][] = [first];
  while (stack.length > 0) {
    const [r, c] = stack.pop() ?? [0, 0];
    for (const [nr, nc] of [
      [r + 1, c],
      [r - 1, c],
      [r, c + 1],
      [r, c - 1],
    ] as const) {
      const id = `r${nr}c${nc}`;
      if (present.has(id) && !seen.has(id)) {
        seen.add(id);
        stack.push([nr, nc]);
      }
    }
  }
  return seen.size === present.size;
}

/**
 * Grid graph with fixed positions. Walls remove cells to form a maze-like layout while keeping
 * the remaining cells connected and both corners present; `walls` fixes the count, `wallRate`
 * picks a share of the cells.
 */
export function gridGraph(
  rows: number,
  cols: number,
  options: GraphOptions & { seed?: number; wallRate?: number; walls?: number } = {},
): GraphSpec {
  const rng = createRng(options.seed ?? 1);
  const cells: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([r, c]);
  const present = new Set(cells.map(([r, c]) => `r${r}c${c}`));
  const wanted = options.walls ?? Math.round((options.wallRate ?? 0) * cells.length);
  const order = rng.shuffle(cells);
  let removed = 0;
  let progress = true;
  // A cell can only go when the rest stays connected; cells skipped as cut points in one pass
  // may become removable later, so keep sweeping until the target is met or nothing changes.
  while (removed < wanted && progress) {
    progress = false;
    for (const [r, c] of order) {
      if (removed >= wanted) break;
      const id = `r${r}c${c}`;
      const isCorner = (r === 0 && c === 0) || (r === rows - 1 && c === cols - 1);
      if (isCorner || !present.has(id)) continue;
      present.delete(id);
      if (gridConnected(present, cells)) {
        removed++;
        progress = true;
      } else present.add(id);
    }
  }
  const nodes: GraphSpec['nodes'] = cells
    .filter(([r, c]) => present.has(`r${r}c${c}`))
    .map(([r, c]) => ({
      id: `r${r}c${c}`,
      label: `${r},${c}`,
      pos: { x: (c + 0.5) / cols, y: (r + 0.5) / rows },
    }));
  const edges: GraphSpec['edges'] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = `r${r}c${c}`;
      if (!present.has(id)) continue;
      if (present.has(`r${r}c${c + 1}`))
        edges.push({ from: id, to: `r${r}c${c + 1}`, weight: weightOf(rng, options) });
      if (present.has(`r${r + 1}c${c}`))
        edges.push({ from: id, to: `r${r + 1}c${c}`, weight: weightOf(rng, options) });
    }
  }
  return finish({ directed: false, weighted: options.weighted ?? false, nodes, edges });
}

export function completeGraph(
  n: number,
  options: GraphOptions & { seed?: number } = {},
): GraphSpec {
  const rng = createRng(options.seed ?? 1);
  const nodes = nodeList(n).map((node, i) => ({
    ...node,
    pos: {
      x: 0.5 + 0.42 * Math.cos((2 * Math.PI * i) / n - Math.PI / 2),
      y: 0.5 + 0.42 * Math.sin((2 * Math.PI * i) / n - Math.PI / 2),
    },
  }));
  const edges: GraphSpec['edges'] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      edges.push({ from: `n${a}`, to: `n${b}`, weight: weightOf(rng, options) });
  return finish({ directed: false, weighted: options.weighted ?? false, nodes, edges });
}

export function cycleGraph(n: number, options: GraphOptions & { seed?: number } = {}): GraphSpec {
  const rng = createRng(options.seed ?? 1);
  const nodes = nodeList(n).map((node, i) => ({
    ...node,
    pos: {
      x: 0.5 + 0.42 * Math.cos((2 * Math.PI * i) / n - Math.PI / 2),
      y: 0.5 + 0.42 * Math.sin((2 * Math.PI * i) / n - Math.PI / 2),
    },
  }));
  const edges: GraphSpec['edges'] = [];
  for (let a = 0; a < n; a++)
    edges.push({ from: `n${a}`, to: `n${(a + 1) % n}`, weight: weightOf(rng, options) });
  return finish({
    directed: options.directed ?? false,
    weighted: options.weighted ?? false,
    nodes,
    edges,
  });
}

/** Whether every node is still reachable from the first one, over an undirected edge list. */
function stillConnected(ids: string[], edges: GraphSpec['edges']): boolean {
  const start = ids[0];
  if (start === undefined) return true;
  const near = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of edges) {
    near.get(e.from)?.push(e.to);
    near.get(e.to)?.push(e.from);
  }
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length > 0) {
    const u = stack.pop();
    if (u === undefined) continue;
    for (const v of near.get(u) ?? []) {
      if (seen.has(v)) continue;
      seen.add(v);
      stack.push(v);
    }
  }
  return seen.size === ids.length;
}

/**
 * A connected graph with an Euler trail: a random connected graph, then the odd-degree
 * nodes paired off so that at most two are left. All even means a closed circuit; the
 * generator leaves one odd pair on some seeds so the open-trail case shows up too.
 *
 * Parity is fixed without ever doubling an edge, because two edges drawn between the
 * same pair land on top of each other and the walk then looks like it crosses one line
 * twice. Three moves, in order of preference: join two odd nodes that are not already
 * joined; route one odd pair through a node joined to neither; or, when the odd nodes
 * are all joined to each other already, delete an edge between two of them, which flips
 * both to even and is only allowed while it leaves the graph connected.
 */
export function eulerianGraph(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  const rng = createRng(seed);
  const base = connectedGraph(seed, n, { ...options, density: 0.4 });
  const edges = base.edges.slice();
  const degree = new Map<string, number>(base.nodes.map((node) => [node.id, 0]));
  const seen = new Set(edges.map((e) => [e.from, e.to].sort().join('-')));
  for (const e of edges) {
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
  }
  const odd = () =>
    base.nodes.map((node) => node.id).filter((id) => (degree.get(id) ?? 0) % 2 === 1);
  const ids = base.nodes.map((node) => node.id);
  const key = (a: string, b: string) => [a, b].sort().join('-');
  const link = (from: string, to: string) => {
    edges.push({ from, to, weight: weightOf(rng, options) });
    seen.add(key(from, to));
    degree.set(from, (degree.get(from) ?? 0) + 1);
    degree.set(to, (degree.get(to) ?? 0) + 1);
  };
  const unlink = (a: string, b: string) => {
    const at = edges.findIndex((e) => key(e.from, e.to) === key(a, b));
    if (at === -1) return;
    edges.splice(at, 1);
    seen.delete(key(a, b));
    degree.set(a, (degree.get(a) ?? 0) - 1);
    degree.set(b, (degree.get(b) ?? 0) - 1);
  };

  let waiting = odd();
  // Two odd nodes are the ends of an open trail, so leaving a pair is a valid graph too.
  const floor = waiting.length >= 2 && rng.int(0, 2) === 0 ? 4 : 2;
  while (waiting.length >= floor && waiting.length >= 2) {
    const before = waiting.length;
    const pair = (): [string, string] | null => {
      for (let i = 0; i < waiting.length; i++)
        for (let j = i + 1; j < waiting.length; j++) {
          const a = waiting[i];
          const b = waiting[j];
          if (a !== undefined && b !== undefined && a !== b && !seen.has(key(a, b))) return [a, b];
        }
      return null;
    };
    const direct = pair();
    if (direct !== null) {
      link(direct[0], direct[1]);
    } else {
      const a = waiting[0] ?? '';
      const b = waiting[1] ?? '';
      const through = ids.find(
        (id) => id !== a && id !== b && !seen.has(key(a, id)) && !seen.has(key(id, b)),
      );
      if (through !== undefined) {
        link(a, through);
        link(through, b);
      } else {
        // every odd pair is already joined: drop one of those edges instead
        const cut = edges.find(
          (e) =>
            waiting.includes(e.from) &&
            waiting.includes(e.to) &&
            stillConnected(
              ids,
              edges.filter((other) => other !== e),
            ),
        );
        if (cut === undefined) break;
        unlink(cut.from, cut.to);
      }
    }
    waiting = odd();
    if (waiting.length >= before) break; // no progress: stop rather than loop forever
  }
  return finish({ ...base, edges });
}

/**
 * A flow network: nodes laid out in layers from a source on the left to a sink on the
 * right, every edge pointing forwards, capacities 1-9. Positions are fixed so the
 * left-to-right reading survives the residual arcs the algorithms add alongside.
 */
export function flowNetwork(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  const rng = createRng(seed);
  const [lo, hi] = options.weightRange ?? [1, 9];
  const size = Math.max(4, n);
  const layers = Math.min(4, Math.max(3, Math.ceil(size / 2)));
  // source alone in the first layer, sink alone in the last, the rest spread between
  const middle: number[][] = Array.from({ length: layers - 2 }, () => []);
  for (let i = 1; i < size - 1; i++) (middle[(i - 1) % (layers - 2)] ?? []).push(i);
  const columns = [[0], ...middle, [size - 1]];
  const nodes: GraphSpec['nodes'] = [];
  columns.forEach((column, x) => {
    column.forEach((i, y) => {
      nodes[i] = {
        id: `n${String(i)}`,
        label: label(i),
        pos: {
          x: 0.08 + (x / (layers - 1)) * 0.84,
          y: column.length === 1 ? 0.5 : 0.12 + (y / (column.length - 1)) * 0.76,
        },
      };
    });
  });
  const edges: GraphSpec['edges'] = [];
  const seen = new Set<string>();
  const link = (a: number, b: number) => {
    const key = `${String(a)}>${String(b)}`;
    if (a === b || seen.has(key)) return;
    seen.add(key);
    edges.push({ from: `n${String(a)}`, to: `n${String(b)}`, weight: rng.int(lo, hi) });
  };
  const pick = (from: number[]) => from[rng.int(0, from.length - 1)] ?? from[0] ?? 0;
  for (let x = 0; x < columns.length - 1; x++) {
    const here = columns[x] ?? [];
    const next = columns[x + 1] ?? [];
    const after = columns[x + 2];
    for (const a of here) {
      link(a, pick(next));
      if (next.length > 1 && rng.int(0, 2) > 0) link(a, pick(next));
      // an occasional edge that skips a layer, which is what makes the flow interesting
      if (after !== undefined && rng.int(0, 3) === 0) link(a, pick(after));
    }
    // nothing in the next layer may be left without a way in
    for (const b of next) if (!edges.some((e) => e.to === `n${String(b)}`)) link(pick(here), b);
  }
  // a flow network is directed and weighted by definition, whatever the caller asked for
  return finish({ directed: true, weighted: true, nodes, edges });
}

/** Random tree: each node after the first attaches to an earlier one. */
export function randomTree(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  return connectedGraph(seed, n, { ...options, density: 0 });
}

/** Two or three connected pieces with no edges between them. */
export function disconnected(seed: number, n: number, options: GraphOptions = {}): GraphSpec {
  const rng = createRng(seed);
  const parts = n >= 6 ? rng.int(2, 3) : 2;
  const sizes: number[] = [];
  let left = n;
  for (let p = 0; p < parts; p++) {
    const size =
      p === parts - 1 ? left : Math.max(1, Math.round(left / (parts - p)) + rng.int(-1, 1));
    sizes.push(Math.min(size, left - (parts - p - 1)));
    left -= sizes[p] ?? 0;
  }
  const nodes: GraphSpec['nodes'] = [];
  const edges: GraphSpec['edges'] = [];
  let offset = 0;
  sizes.forEach((size, p) => {
    const piece = connectedGraph(seed * 31 + p, size, options);
    for (const node of piece.nodes) {
      const i = offset + Number(node.id.slice(1));
      nodes.push({ id: `n${i}`, label: label(i) });
    }
    for (const e of piece.edges) {
      edges.push({
        from: `n${offset + Number(e.from.slice(1))}`,
        to: `n${offset + Number(e.to.slice(1))}`,
        weight: e.weight,
      });
    }
    offset += size;
  });
  return finish({
    directed: options.directed ?? false,
    weighted: options.weighted ?? false,
    nodes,
    edges,
  });
}

/** Dispatch by kind, for the input panel. */
export function generateGraph(
  kind: GraphKind,
  seed: number,
  n: number,
  options: GraphOptions = {},
): GraphSpec {
  switch (kind) {
    case 'connected':
      return connectedGraph(seed, n, options);
    case 'dag':
      return dag(seed, n, options);
    case 'bipartite':
      return bipartite(seed, n, options);
    case 'grid': {
      const cells = Math.ceil(n * 1.3);
      const cols = Math.max(2, Math.ceil(Math.sqrt(cells)));
      const rows = Math.max(2, Math.ceil(cells / cols));
      return gridGraph(rows, cols, { ...options, seed, walls: rows * cols - n });
    }
    case 'complete':
      return completeGraph(Math.min(n, 8), { ...options, seed });
    case 'cycle':
      return cycleGraph(Math.max(3, n), { ...options, seed });
    case 'tree':
      return randomTree(seed, n, options);
    case 'disconnected':
      return disconnected(seed, n, options);
    case 'eulerian':
      return eulerianGraph(seed, n, options);
    case 'flow':
      return flowNetwork(seed, n, options);
  }
}

/** Curated small graphs with fixed positions, keyed by name. */
export const PRESETS: Record<string, GraphSpec> = {
  /**
   * A crown graph: three nodes on each side, every node joined to both opposite nodes but not to
   * the one facing it. It is bipartite, so two colours are enough — but listed a0, b0, a1, b1,
   * a2, b2 first-fit takes three, which is the standard witness that greedy colouring depends on
   * the order. The same graph makes a backtracking search actually backtrack and still succeed.
   */
  'crown-6': {
    directed: false,
    weighted: false,
    nodes: [
      { id: 'n0', label: 'A', pos: { x: 0.2, y: 0.2 } },
      { id: 'n1', label: 'B', pos: { x: 0.8, y: 0.2 } },
      { id: 'n2', label: 'C', pos: { x: 0.2, y: 0.5 } },
      { id: 'n3', label: 'D', pos: { x: 0.8, y: 0.5 } },
      { id: 'n4', label: 'E', pos: { x: 0.2, y: 0.8 } },
      { id: 'n5', label: 'F', pos: { x: 0.8, y: 0.8 } },
    ],
    edges: [
      { from: 'n0', to: 'n3' },
      { from: 'n0', to: 'n5' },
      { from: 'n2', to: 'n1' },
      { from: 'n2', to: 'n5' },
      { from: 'n4', to: 'n1' },
      { from: 'n4', to: 'n3' },
    ],
  },
  'classic-7': {
    directed: false,
    weighted: true,
    nodes: [
      { id: 'n0', label: 'A', pos: { x: 0.12, y: 0.5 } },
      { id: 'n1', label: 'B', pos: { x: 0.35, y: 0.2 } },
      { id: 'n2', label: 'C', pos: { x: 0.35, y: 0.8 } },
      { id: 'n3', label: 'D', pos: { x: 0.6, y: 0.5 } },
      { id: 'n4', label: 'E', pos: { x: 0.62, y: 0.15 } },
      { id: 'n5', label: 'F', pos: { x: 0.62, y: 0.85 } },
      { id: 'n6', label: 'G', pos: { x: 0.88, y: 0.5 } },
    ],
    edges: [
      { from: 'n0', to: 'n1', weight: 4 },
      { from: 'n0', to: 'n2', weight: 3 },
      { from: 'n1', to: 'n3', weight: 5 },
      { from: 'n1', to: 'n4', weight: 6 },
      { from: 'n2', to: 'n3', weight: 1 },
      { from: 'n2', to: 'n5', weight: 7 },
      { from: 'n3', to: 'n4', weight: 2 },
      { from: 'n3', to: 'n5', weight: 3 },
      { from: 'n4', to: 'n6', weight: 4 },
      { from: 'n5', to: 'n6', weight: 5 },
    ],
  },
  'dag-6': {
    directed: true,
    weighted: false,
    nodes: [
      { id: 'n0', label: 'A', pos: { x: 0.1, y: 0.3 } },
      { id: 'n1', label: 'B', pos: { x: 0.1, y: 0.7 } },
      { id: 'n2', label: 'C', pos: { x: 0.4, y: 0.2 } },
      { id: 'n3', label: 'D', pos: { x: 0.4, y: 0.8 } },
      { id: 'n4', label: 'E', pos: { x: 0.7, y: 0.5 } },
      { id: 'n5', label: 'F', pos: { x: 0.92, y: 0.5 } },
    ],
    edges: [
      { from: 'n0', to: 'n2' },
      { from: 'n0', to: 'n3' },
      { from: 'n1', to: 'n3' },
      { from: 'n2', to: 'n4' },
      { from: 'n3', to: 'n4' },
      { from: 'n4', to: 'n5' },
      { from: 'n1', to: 'n5' },
    ],
  },
};
