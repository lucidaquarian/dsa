import type {
  ArraySnapshot,
  CompositeSnapshot,
  GraphSnapshot,
  GridSnapshot,
  HashSnapshot,
  LinkedSnapshot,
  SnapshotMap,
  TracedKind,
  TreeSnapshot,
} from './trace';

/**
 * One-sentence text alternatives for the structure on the canvas. Screen readers
 * get the shape and the interesting positions; the step narration (which the
 * explanation panel announces) carries what just happened.
 */

/** Values listed in full before the description switches to a count. */
const MAX_LISTED = 24;

function listValues(values: (number | string)[]): string {
  if (values.length <= MAX_LISTED) return values.join(', ');
  return `${values.slice(0, MAX_LISTED).join(', ')}, and ${values.length - MAX_LISTED} more`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "i at index 3, j at index 7", in the order the pointers were set. */
function describePointers<T>(pointers: Record<string, T>, place: (value: T) => string): string {
  const parts = Object.entries(pointers).map(([name, value]) => `${name} ${place(value)}`);
  return parts.length === 0 ? '' : ` Pointers: ${parts.join(', ')}.`;
}

/** " 3 edges marked." — the highlighted parts, which is how progress shows on a graph or grid. */
function marked(count: number, noun: string): string {
  return count === 0 ? '' : ` ${plural(count, noun)} marked.`;
}

/** Distinct ids across a list of highlight groups. */
function countIds(groups: { ids: string[] }[]): number {
  return new Set(groups.flatMap((g) => g.ids)).size;
}

function describeArray(s: ArraySnapshot): string {
  const n = s.elements.length;
  if (n === 0) return 'Empty array.';
  if (s.mode === 'chars') {
    const text = s.elements.map((e) => String.fromCodePoint(e.value)).join('');
    const window = s.window
      ? ` Pattern "${s.window.values.map((c) => String.fromCodePoint(c)).join('')}" aligned at index ${s.window.offset}.`
      : '';
    return (
      `Text of ${plural(n, 'character')}: "${text}".` +
      window +
      describePointers(s.pointers, (i) => `at index ${i}`)
    );
  }
  const sorted = s.sorted.length > 0 ? ` ${s.sorted.length} of them in final position.` : '';
  const aux = s.aux ? ` Auxiliary array: ${listValues(s.aux)}.` : '';
  return (
    `Array of ${plural(n, 'value')}: ${listValues(s.elements.map((e) => e.value))}.` +
    sorted +
    describePointers(s.pointers, (i) => `at index ${i}`) +
    aux
  );
}

function describeLinked(s: LinkedSnapshot): string {
  const noun = s.mode === 'stack' ? 'Stack' : s.mode === 'queue' ? 'Queue' : 'Linked list';
  const chain = s.layout ?? chainOrder(s);
  // A node with no pointer to it is still drawn, so never report an empty list while nodes exist.
  const ids = chain.length > 0 ? chain : Object.keys(s.nodes);
  const values = ids.map((id) => s.nodes[id]?.value ?? '?');
  if (values.length === 0) return `${noun} is empty.`;
  const shape = `${s.doubly ? 'doubly linked' : 'singly linked'}${s.circular ? ', circular' : ''}`;
  return (
    `${noun} of ${plural(values.length, 'node')} (${shape}): ${listValues(values)}.` +
    describePointers(s.pointers, (id) => `on ${String(s.nodes[id]?.value ?? id)}`)
  );
}

/** Node ids from the root pointer along `next`, stopping on a repeat so a cycle terminates. */
function chainOrder(s: LinkedSnapshot): string[] {
  const root = s.pointers.head ?? s.pointers.top ?? s.pointers.front;
  const order: string[] = [];
  const seen = new Set<string>();
  let id: string | null | undefined = root;
  while (id != null && !seen.has(id)) {
    seen.add(id);
    order.push(id);
    id = s.next[id];
  }
  return order;
}

/** Ids reachable from the root: the renderer draws these, and nothing else. */
function treeNodes(s: TreeSnapshot): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string | null): void => {
    if (id === null || seen.has(id)) return;
    const node = s.nodes[id];
    if (!node) return;
    seen.add(id);
    out.push(id);
    walk(node.left);
    walk(node.right);
  };
  walk(s.root);
  return out;
}

function treeHeight(s: TreeSnapshot, id: string | null, seen = new Set<string>()): number {
  if (id === null || seen.has(id)) return 0;
  seen.add(id);
  const node = s.nodes[id];
  if (!node) return 0;
  return 1 + Math.max(treeHeight(s, node.left, seen), treeHeight(s, node.right, seen));
}

function describeTree(s: TreeSnapshot): string {
  const count = treeNodes(s).length;
  if (count === 0 || s.root === null) return 'Empty tree.';
  const root = s.nodes[s.root];
  const visited =
    s.visited.length > 0
      ? ` Visited so far: ${listValues(s.visited.map((id) => s.nodes[id]?.value ?? id))}.`
      : '';
  return (
    `Binary tree of ${plural(count, 'node')}, root ${String(root?.value ?? '?')}, ` +
    `height ${treeHeight(s, s.root)}.` +
    visited +
    describePointers(s.pointers, (id) => `on ${String(s.nodes[id]?.value ?? id)}`)
  );
}

function describeGraph(s: GraphSnapshot): string {
  const nodes = Object.keys(s.nodes).length;
  const edges = Object.keys(s.edges).length;
  if (nodes === 0) return 'Empty graph.';
  const kind = `${s.directed ? 'Directed' : 'Undirected'}${s.weighted ? ', weighted' : ''}`;
  const visited = s.visited.length > 0 ? ` ${s.visited.length} visited.` : '';
  return (
    `${kind} graph with ${plural(nodes, 'node')} and ${plural(edges, 'edge')}.` +
    visited +
    marked(countIds(s.highlights), 'node') +
    marked(countIds(s.edgeHighlights), 'edge') +
    describePointers(s.pointers, (id) => `on ${s.nodes[id]?.label ?? id}`)
  );
}

function describeGrid(s: GridSnapshot): string {
  const filled = s.cells.reduce(
    (total, row) => total + row.filter((cell) => cell !== null).length,
    0,
  );
  const path = s.path.length > 0 ? ` A path of ${plural(s.path.length, 'cell')} is marked.` : '';
  const cells = new Set(s.highlights.flatMap((h) => h.cells.map(([r, c]) => `${r},${c}`)));
  return (
    `Table of ${plural(s.rows, 'row')} and ${plural(s.cols, 'column')}, ` +
    `${filled} of ${s.rows * s.cols} cells filled.` +
    marked(cells.size, 'cell') +
    path +
    describePointers(s.pointers, ([row, col]) => `at row ${row}, column ${col}`)
  );
}

function describeHash(s: HashSnapshot): string {
  const load = s.capacity === 0 ? 0 : Math.round((s.size / s.capacity) * 100);
  const detail =
    s.mode === 'chaining'
      ? ` Longest chain: ${Math.max(0, ...s.buckets.map((b) => b.length))}.`
      : ` ${plural(s.tombstones.filter(Boolean).length, 'tombstone')}.`;
  return (
    `${s.mode === 'chaining' ? 'Chained' : 'Open addressing'} hash table with ` +
    `${plural(s.capacity, 'slot')} holding ${plural(s.size, 'key')}, load factor ${load}%.` +
    detail +
    describePointers(s.pointers, (slot) => `at slot ${slot}`)
  );
}

function describeComposite(s: CompositeSnapshot): string {
  if (s.panels.length === 0) return 'No panels.';
  return s.panels
    .map((panel) => `${panel.title}. ${describeSnapshot(panel.kind, panel.state)}`)
    .join(' ');
}

/** Text alternative for the structure a renderer is drawing. */
export function describeSnapshot(structure: TracedKind, snapshot: SnapshotMap[TracedKind]): string {
  switch (structure) {
    case 'array':
      return describeArray(snapshot as ArraySnapshot);
    case 'grid':
      return describeGrid(snapshot as GridSnapshot);
    case 'linked':
      return describeLinked(snapshot as LinkedSnapshot);
    case 'tree':
      return describeTree(snapshot as TreeSnapshot);
    case 'graph':
      return describeGraph(snapshot as GraphSnapshot);
    case 'hash':
      return describeHash(snapshot as HashSnapshot);
    case 'composite':
      return describeComposite(snapshot as CompositeSnapshot);
  }
}
