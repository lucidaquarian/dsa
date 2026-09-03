import type { GraphEdge, GraphEvent, GraphNode, GraphSnapshot } from '../trace';

/** Plain description of a graph, as produced by generators and presets. */
export interface GraphSpec {
  directed: boolean;
  weighted: boolean;
  nodes: { id: string; label?: string; pos?: { x: number; y: number } }[];
  edges: { from: string; to: string; weight?: number }[];
}

export function createGraphSnapshot(spec: GraphSpec): GraphSnapshot {
  const nodes: Record<string, GraphNode> = {};
  for (const n of spec.nodes) {
    if (n.id in nodes) throw new RangeError(`Duplicate node id: ${n.id}`);
    nodes[n.id] = { id: n.id, label: n.label ?? n.id, pos: n.pos ?? null, meta: {} };
  }
  const edges: Record<string, GraphEdge> = {};
  spec.edges.forEach((e, i) => {
    if (!(e.from in nodes) || !(e.to in nodes))
      throw new RangeError(`Edge ${e.from}-${e.to} refers to an unknown node`);
    const id = `e${i}`;
    edges[id] = { id, from: e.from, to: e.to, weight: spec.weighted ? (e.weight ?? 1) : null };
  });
  return {
    directed: spec.directed,
    weighted: spec.weighted,
    nodes,
    edges,
    pointers: {},
    visited: [],
    highlights: [],
    edgeHighlights: [],
    auxiliary: {},
  };
}

function assertNode(state: GraphSnapshot, id: string): GraphNode {
  const n = state.nodes[id];
  if (!n) throw new RangeError(`Unknown node id: ${id}`);
  return n;
}
function assertEdge(state: GraphSnapshot, id: string): GraphEdge {
  const e = state.edges[id];
  if (!e) throw new RangeError(`Unknown edge id: ${id}`);
  return e;
}

export interface Neighbor {
  edgeId: string;
  to: string;
  weight: number | null;
}

/** Outgoing neighbours (both directions for undirected graphs), in stable edge order. */
export function neighbors(state: GraphSnapshot, id: string): Neighbor[] {
  assertNode(state, id);
  const out: Neighbor[] = [];
  for (const e of Object.values(state.edges)) {
    if (e.from === id) out.push({ edgeId: e.id, to: e.to, weight: e.weight });
    else if (!state.directed && e.to === id)
      out.push({ edgeId: e.id, to: e.from, weight: e.weight });
  }
  return out;
}

/** First edge from `a` to `b` (either direction when undirected), or null. */
export function edgeBetween(state: GraphSnapshot, a: string, b: string): GraphEdge | null {
  for (const e of Object.values(state.edges)) {
    if (e.from === a && e.to === b) return e;
    if (!state.directed && e.from === b && e.to === a) return e;
  }
  return null;
}

/** Node ids in insertion order. */
export function nodeIds(state: GraphSnapshot): string[] {
  return Object.keys(state.nodes);
}

/** Pure reducer: returns a new snapshot, never mutates the input. */
export function applyGraphEvent(state: GraphSnapshot, event: GraphEvent): GraphSnapshot {
  switch (event.type) {
    case 'addNode': {
      if (event.id in state.nodes) throw new RangeError(`Duplicate node id: ${event.id}`);
      const node: GraphNode = {
        id: event.id,
        label: event.label,
        pos: event.pos ?? null,
        meta: {},
      };
      return { ...state, nodes: { ...state.nodes, [event.id]: node } };
    }
    case 'removeNode': {
      assertNode(state, event.id);
      const gone = new Set(
        Object.values(state.edges)
          .filter((e) => e.from === event.id || e.to === event.id)
          .map((e) => e.id),
      );
      const strip = (ids: string[]) => ids.filter((id) => id !== event.id);
      return {
        ...state,
        nodes: Object.fromEntries(Object.entries(state.nodes).filter(([id]) => id !== event.id)),
        edges: Object.fromEntries(Object.entries(state.edges).filter(([id]) => !gone.has(id))),
        pointers: Object.fromEntries(
          Object.entries(state.pointers).filter(([, id]) => id !== event.id),
        ),
        visited: strip(state.visited),
        highlights: state.highlights
          .map((h) => ({ ...h, ids: strip(h.ids) }))
          .filter((h) => h.ids.length > 0),
        edgeHighlights: state.edgeHighlights
          .map((h) => ({ ...h, ids: h.ids.filter((id) => !gone.has(id)) }))
          .filter((h) => h.ids.length > 0),
      };
    }
    case 'addEdge': {
      if (event.id in state.edges) throw new RangeError(`Duplicate edge id: ${event.id}`);
      assertNode(state, event.from);
      assertNode(state, event.to);
      const edge: GraphEdge = {
        id: event.id,
        from: event.from,
        to: event.to,
        weight: state.weighted ? (event.weight ?? 1) : null,
      };
      return { ...state, edges: { ...state.edges, [event.id]: edge } };
    }
    case 'removeEdge': {
      assertEdge(state, event.id);
      return {
        ...state,
        edges: Object.fromEntries(Object.entries(state.edges).filter(([id]) => id !== event.id)),
        edgeHighlights: state.edgeHighlights
          .map((h) => ({ ...h, ids: h.ids.filter((id) => id !== event.id) }))
          .filter((h) => h.ids.length > 0),
      };
    }
    case 'setEdgeWeight': {
      const e = assertEdge(state, event.id);
      return { ...state, edges: { ...state.edges, [e.id]: { ...e, weight: event.weight } } };
    }
    case 'visit': {
      assertNode(state, event.id);
      if (state.visited.includes(event.id)) return state;
      return { ...state, visited: [...state.visited, event.id] };
    }
    case 'highlightNode': {
      for (const id of event.ids) assertNode(state, id);
      return {
        ...state,
        highlights: state.highlights
          .filter((h) => h.style !== event.style)
          .concat({ ids: event.ids.slice(), style: event.style }),
      };
    }
    case 'highlightEdge': {
      for (const id of event.ids) assertEdge(state, id);
      return {
        ...state,
        edgeHighlights: state.edgeHighlights
          .filter((h) => h.style !== event.style)
          .concat({ ids: event.ids.slice(), style: event.style }),
      };
    }
    case 'setNodeMeta': {
      const n = assertNode(state, event.id);
      const meta: Record<string, number | string> = Object.fromEntries(
        Object.entries(n.meta).filter(([k]) => k !== event.key),
      );
      if (event.value !== null) meta[event.key] = event.value;
      return { ...state, nodes: { ...state.nodes, [n.id]: { ...n, meta } } };
    }
    case 'pointer': {
      if (event.id === null) {
        return {
          ...state,
          pointers: Object.fromEntries(
            Object.entries(state.pointers).filter(([n]) => n !== event.name),
          ),
        };
      }
      assertNode(state, event.id);
      return { ...state, pointers: { ...state.pointers, [event.name]: event.id } };
    }
    case 'auxiliary':
      return {
        ...state,
        auxiliary: { ...state.auxiliary, [event.name]: { kind: event.kind, state: event.state } },
      };
    case 'note':
      return state;
    case 'clear':
      return { ...state, highlights: [], edgeHighlights: [], visited: [] };
  }
}
