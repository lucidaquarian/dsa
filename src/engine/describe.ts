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

/** "1 comparison", "3 comparisons" — narration reads badly without it. */
export function plural(n: number, one: string, many = `${one}s`): string {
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

/** " 1 value marked as found." — a search result is a highlight, and has to be read out. */
function describeHighlights(groups: { indices: number[]; style: string }[], noun: string): string {
  const byStyle = new Map<string, Set<number>>();
  for (const group of groups) {
    const set = byStyle.get(group.style) ?? new Set<number>();
    for (const index of group.indices) set.add(index);
    byStyle.set(group.style, set);
  }
  const parts = [...byStyle.entries()]
    .filter(([, set]) => set.size > 0)
    .map(([style, set]) => `${plural(set.size, noun)} marked as ${style}`);
  return parts.length === 0 ? '' : ` ${parts.join(', ')}.`;
}

/** The small numbers algorithms write next to nodes: distances, balance factors, discovery times. */
function describeMeta(entries: [string, Record<string, number | string>][]): string {
  const parts = entries
    .filter(([, meta]) => Object.keys(meta).length > 0)
    .map(
      ([name, meta]) =>
        `${name} ${Object.entries(meta)
          .map(([k, v]) => `${k} ${v}`)
          .join(' ')}`,
    );
  return parts.length === 0 ? '' : ` Labels: ${listValues(parts)}.`;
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
      describeHighlights(s.highlights, 'character') +
      describeHighlights(s.windowHighlights, 'pattern character') +
      describePointers(s.pointers, (i) => `at index ${i}`) +
      (s.aux ? ` Auxiliary array: ${listValues(s.aux)}.` : '')
    );
  }
  const sorted = s.sorted.length > 0 ? ` ${s.sorted.length} of them in final position.` : '';
  const ranges = Object.entries(s.ranges)
    .map(([name, [from, to]]) => `${name} covers indices ${from} to ${to}`)
    .join(', ');
  const aux = s.aux ? ` Auxiliary array: ${listValues(s.aux)}.` : '';
  return (
    `Array of ${plural(n, 'value')}: ${listValues(s.elements.map((e) => e.value))}.` +
    sorted +
    (ranges === '' ? '' : ` ${ranges}.`) +
    describeHighlights(s.highlights, 'value') +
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
  const highlighted = new Set(s.highlights.flatMap((h) => h.ids));
  return (
    `${noun} of ${plural(values.length, 'node')} (${shape}): ${listValues(values)}.` +
    (s.visited.length > 0 ? ` ${s.visited.length} visited.` : '') +
    marked(highlighted.size, 'node') +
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
function treeNodes(s: TreeSnapshot, order: 'pre-order' | 'in-order' = 'pre-order'): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string | null): void => {
    if (id === null || seen.has(id)) return;
    const node = s.nodes[id];
    if (!node) return;
    seen.add(id);
    if (order === 'pre-order') out.push(id);
    walk(node.left);
    if (order === 'in-order') out.push(id);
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
  const all = Object.keys(s.nodes);
  if (all.length === 0) return 'Empty tree.';
  const drawnIds = treeNodes(s);
  // A node created before it is linked is drawn on its own; the label must not deny it.
  const loose = all.filter((id) => !drawnIds.includes(id)).map((id) => s.nodes[id]?.value ?? '?');
  const waiting =
    loose.length > 0
      ? ` ${plural(loose.length, 'node')} not linked in yet: ${listValues(loose)}.`
      : '';
  const count = drawnIds.length;
  if (count === 0 || s.root === null) return `No tree yet.${waiting}`;
  const root = s.nodes[s.root];
  const visited =
    s.visited.length > 0
      ? ` Visited so far: ${listValues(s.visited.map((id) => s.nodes[id]?.value ?? id))}.`
      : '';
  const inOrder = treeNodes(s, 'in-order').map((id) => s.nodes[id]?.value ?? '?');
  const meta = describeMeta(
    drawnIds.map((id) => [String(s.nodes[id]?.value ?? id), s.nodes[id]?.meta ?? {}]),
  );
  return (
    `Binary tree of ${plural(count, 'node')}, root ${String(root?.value ?? '?')}, ` +
    `height ${treeHeight(s, s.root)}: ${listValues(inOrder)}.` +
    waiting +
    visited +
    meta +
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
    describeMeta(Object.values(s.nodes).map((n) => [n.label, n.meta])) +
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
  // The numbers in the table are the answer a table-filling algorithm is computing, so the
  // label has to carry them: a count alone reads the same before and after the run.
  const values = listValues(s.cells.flat().map((cell) => cell ?? '-'));
  const named = (labels: string[] | null, noun: string): string =>
    labels === null
      ? ''
      : ` ${noun}: ${listValues(labels.map((l) => (l === '' ? '(blank)' : l)))}.`;
  return (
    `Table of ${plural(s.rows, 'row')} and ${plural(s.cols, 'column')}, ` +
    `${filled} of ${s.rows * s.cols} cells filled: ${values}.` +
    named(s.rowLabels, 'Rows') +
    named(s.colLabels, 'Columns') +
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
  // The keys are drawn as text, so the label has to carry them: the wrapper hides the markup.
  const occupied = s.buckets
    .map((bucket, slot) => [slot, bucket] as const)
    .filter(([, bucket]) => bucket.length > 0)
    .map(([slot, bucket]) => `slot ${slot}: ${bucket.map((e) => e.key).join(', ')}`);
  const keys = occupied.length === 0 ? '' : ` Contents: ${listValues(occupied)}.`;
  return (
    `${s.mode === 'chaining' ? 'Chained' : 'Open addressing'} hash table with ` +
    `${plural(s.capacity, 'slot')} holding ${plural(s.size, 'key')}, load factor ${load}%.` +
    keys +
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
