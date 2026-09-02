import type { LinkedEvent, LinkedMode, LinkedSnapshot, NodeValue } from '../trace';

export interface LinkedOptions {
  mode?: LinkedMode;
  doubly?: boolean;
  circular?: boolean;
  /** Prefix for generated node ids. */
  idPrefix?: string;
}

/** The pointer name that anchors rendering for each mode. */
export const ROOT_POINTER: Readonly<Record<LinkedMode, string>> = {
  list: 'head',
  stack: 'top',
  queue: 'front',
};

export function createLinkedSnapshot(
  values: readonly NodeValue[],
  options: LinkedOptions = {},
): LinkedSnapshot {
  const mode = options.mode ?? 'list';
  const prefix = options.idPrefix ?? 'n';
  const ids = values.map((_, i) => `${prefix}${i}`);
  const nodes: LinkedSnapshot['nodes'] = {};
  const next: LinkedSnapshot['next'] = {};
  values.forEach((value, i) => {
    const id = `${prefix}${i}`;
    nodes[id] = { id, value };
    next[id] = ids[i + 1] ?? (options.circular ? (ids[0] ?? null) : null);
  });
  const pointers: Record<string, string> = {};
  const first = ids[0];
  const last = ids[ids.length - 1];
  if (first !== undefined && last !== undefined) {
    pointers[ROOT_POINTER[mode]] = first;
    if (mode === 'list') pointers.tail = last;
    if (mode === 'queue') pointers.rear = last;
  }
  return {
    mode,
    doubly: options.doubly ?? false,
    circular: options.circular ?? false,
    nodes,
    next,
    pointers,
    layout: null,
    visited: [],
    highlights: [],
    edgeHighlights: [],
    auxiliary: {},
  };
}

function assertNode(state: LinkedSnapshot, id: string): void {
  if (!(id in state.nodes)) throw new RangeError(`Unknown node id: ${id}`);
}

/** Ids reachable from the root pointer following `next`, stopping at cycles. */
export function chainFrom(state: LinkedSnapshot, start: string | null | undefined): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  let id = start ?? null;
  while (id !== null && !seen.has(id) && id in state.nodes) {
    order.push(id);
    seen.add(id);
    id = state.next[id] ?? null;
  }
  return order;
}

/** Pure reducer: returns a new snapshot, never mutates the input. */
export function applyLinkedEvent(state: LinkedSnapshot, event: LinkedEvent): LinkedSnapshot {
  switch (event.type) {
    case 'createNode': {
      if (event.id in state.nodes) throw new RangeError(`Duplicate node id: ${event.id}`);
      return {
        ...state,
        nodes: { ...state.nodes, [event.id]: { id: event.id, value: event.value } },
        next: { ...state.next, [event.id]: null },
      };
    }
    case 'deleteNode': {
      assertNode(state, event.id);
      const nodes = Object.fromEntries(
        Object.entries(state.nodes).filter(([id]) => id !== event.id),
      );
      const next = Object.fromEntries(
        Object.entries(state.next)
          .filter(([id]) => id !== event.id)
          .map(([id, to]) => [id, to === event.id ? null : to] as const),
      );
      const pointers = Object.fromEntries(
        Object.entries(state.pointers).filter(([, id]) => id !== event.id),
      );
      const strip = (ids: string[]) => ids.filter((id) => id !== event.id);
      return {
        ...state,
        nodes,
        next,
        pointers,
        layout: state.layout ? strip(state.layout) : null,
        visited: strip(state.visited),
        highlights: state.highlights
          .map((h) => ({ ...h, ids: strip(h.ids) }))
          .filter((h) => h.ids.length > 0),
        edgeHighlights: state.edgeHighlights
          .map((h) => ({
            ...h,
            edges: h.edges.filter(([a, b]) => a !== event.id && b !== event.id),
          }))
          .filter((h) => h.edges.length > 0),
      };
    }
    case 'link': {
      assertNode(state, event.from);
      if (event.to !== null) assertNode(state, event.to);
      return { ...state, next: { ...state.next, [event.from]: event.to } };
    }
    case 'visit': {
      assertNode(state, event.id);
      if (state.visited.includes(event.id)) return state;
      return { ...state, visited: [...state.visited, event.id] };
    }
    case 'highlightNode': {
      for (const id of event.ids) assertNode(state, id);
      const highlights = state.highlights
        .filter((h) => h.style !== event.style)
        .concat({ ids: event.ids.slice(), style: event.style });
      return { ...state, highlights };
    }
    case 'highlightEdge': {
      for (const [a, b] of event.edges) {
        assertNode(state, a);
        assertNode(state, b);
      }
      const edgeHighlights = state.edgeHighlights
        .filter((h) => h.style !== event.style)
        .concat({
          edges: event.edges.map(([a, b]) => [a, b] as [string, string]),
          style: event.style,
        });
      return { ...state, edgeHighlights };
    }
    case 'setNodeValue': {
      assertNode(state, event.id);
      return {
        ...state,
        nodes: { ...state.nodes, [event.id]: { id: event.id, value: event.value } },
      };
    }
    case 'pointer': {
      if (event.id === null) {
        const pointers = Object.fromEntries(
          Object.entries(state.pointers).filter(([name]) => name !== event.name),
        );
        return { ...state, pointers };
      }
      assertNode(state, event.id);
      return { ...state, pointers: { ...state.pointers, [event.name]: event.id } };
    }
    case 'layout': {
      if (event.ids) for (const id of event.ids) assertNode(state, id);
      return { ...state, layout: event.ids ? event.ids.slice() : null };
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
