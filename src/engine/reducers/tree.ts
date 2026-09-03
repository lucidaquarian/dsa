import type { NodeValue, TreeEvent, TreeNode, TreeSnapshot } from '../trace';

export interface TreeOptions {
  showNullSlots?: boolean;
}

export function createTreeSnapshot(options: TreeOptions = {}): TreeSnapshot {
  return {
    root: null,
    nodes: {},
    pointers: {},
    visited: [],
    highlights: [],
    edgeHighlights: [],
    showNullSlots: options.showNullSlots ?? false,
    auxiliary: {},
  };
}

function assertNode(state: TreeSnapshot, id: string): TreeNode {
  const node = state.nodes[id];
  if (!node) throw new RangeError(`Unknown node id: ${id}`);
  return node;
}

/** Parent id and side of `id`, or null when it is the root or detached. */
export function parentOf(
  state: TreeSnapshot,
  id: string,
): { parent: string; side: 'left' | 'right' } | null {
  for (const node of Object.values(state.nodes)) {
    if (node.left === id) return { parent: node.id, side: 'left' };
    if (node.right === id) return { parent: node.id, side: 'right' };
  }
  return null;
}

/** Ids reachable from the root in pre-order, with a cycle guard. */
export function reachable(state: TreeSnapshot, start: string | null = state.root): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const stack: (string | null)[] = [start];
  while (stack.length > 0) {
    const id = stack.pop() ?? null;
    if (id === null || seen.has(id)) continue;
    const node = state.nodes[id];
    if (!node) continue;
    seen.add(id);
    out.push(id);
    stack.push(node.right, node.left);
  }
  return out;
}

export function inorder(state: TreeSnapshot, start: string | null = state.root): NodeValue[] {
  const out: NodeValue[] = [];
  const seen = new Set<string>();
  const walk = (id: string | null) => {
    if (id === null || seen.has(id)) return;
    const node = state.nodes[id];
    if (!node) return;
    seen.add(id);
    walk(node.left);
    out.push(node.value);
    walk(node.right);
  };
  walk(start);
  return out;
}

/** Height in nodes; a cycle guard keeps a malformed snapshot from recursing forever. */
export function height(state: TreeSnapshot, id: string | null, seen = new Set<string>()): number {
  if (id === null || seen.has(id)) return 0;
  const node = state.nodes[id];
  if (!node) return 0;
  seen.add(id);
  return 1 + Math.max(height(state, node.left, seen), height(state, node.right, seen));
}

/** Pure reducer: returns a new snapshot, never mutates the input. */
export function applyTreeEvent(state: TreeSnapshot, event: TreeEvent): TreeSnapshot {
  switch (event.type) {
    case 'createNode': {
      if (event.id in state.nodes) throw new RangeError(`Duplicate node id: ${event.id}`);
      const node: TreeNode = {
        id: event.id,
        value: event.value,
        left: null,
        right: null,
        meta: {},
      };
      return { ...state, nodes: { ...state.nodes, [event.id]: node } };
    }
    case 'deleteNode': {
      assertNode(state, event.id);
      const nodes: Record<string, TreeNode> = {};
      for (const [id, node] of Object.entries(state.nodes)) {
        if (id === event.id) continue;
        nodes[id] = {
          ...node,
          left: node.left === event.id ? null : node.left,
          right: node.right === event.id ? null : node.right,
        };
      }
      const strip = (ids: string[]) => ids.filter((id) => id !== event.id);
      return {
        ...state,
        root: state.root === event.id ? null : state.root,
        nodes,
        pointers: Object.fromEntries(
          Object.entries(state.pointers).filter(([, id]) => id !== event.id),
        ),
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
    case 'setChild': {
      const parent = assertNode(state, event.parent);
      if (event.child !== null) {
        assertNode(state, event.child);
        if (event.child === event.parent) throw new RangeError('A node cannot be its own child');
      }
      return {
        ...state,
        nodes: { ...state.nodes, [parent.id]: { ...parent, [event.side]: event.child } },
      };
    }
    case 'setRoot': {
      if (event.id !== null) assertNode(state, event.id);
      return { ...state, root: event.id };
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
      const node = assertNode(state, event.id);
      return { ...state, nodes: { ...state.nodes, [node.id]: { ...node, value: event.value } } };
    }
    case 'setNodeMeta': {
      const node = assertNode(state, event.id);
      const meta: Record<string, number | string> = Object.fromEntries(
        Object.entries(node.meta).filter(([k]) => k !== event.key),
      );
      if (event.value !== null) meta[event.key] = event.value;
      return { ...state, nodes: { ...state.nodes, [node.id]: { ...node, meta } } };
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
    case 'rotate': {
      assertNode(state, event.pivot);
      return state;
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

/** Builds a BST from values in insertion order, without emitting events. Duplicates go right. */
export function buildBst(
  values: readonly NodeValue[],
  options: TreeOptions = {},
  idPrefix = 't',
): TreeSnapshot {
  let state = createTreeSnapshot(options);
  values.forEach((value, i) => {
    const id = `${idPrefix}${i}`;
    state = applyTreeEvent(state, { type: 'createNode', id, value });
    if (state.root === null) {
      state = applyTreeEvent(state, { type: 'setRoot', id });
      return;
    }
    let cur = state.root;
    for (;;) {
      const node = state.nodes[cur];
      if (!node) break;
      const side: 'left' | 'right' = value < node.value ? 'left' : 'right';
      const next = node[side];
      if (next === null) {
        state = applyTreeEvent(state, { type: 'setChild', parent: cur, side, child: id });
        break;
      }
      cur = next;
    }
  });
  return state;
}
