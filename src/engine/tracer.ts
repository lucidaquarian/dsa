import { applyArrayEvent, createArraySnapshot } from './reducers/array';
import {
  applyGridEvent,
  createGridSnapshot,
  gridFromCells,
  type GridOptions,
} from './reducers/grid';
import {
  applyLinkedEvent,
  chainFrom,
  createLinkedSnapshot,
  ROOT_POINTER,
  type LinkedOptions,
} from './reducers/linked';
import {
  applyTreeEvent,
  buildBst,
  createTreeSnapshot,
  height,
  inorder,
  parentOf,
  reachable,
  type TreeOptions,
} from './reducers/tree';
import { applyCompositeEvent, createCompositeSnapshot } from './reducers/composite';
import {
  applyGraphEvent,
  createGraphSnapshot,
  edgeBetween,
  neighbors,
  nodeIds,
  type GraphSpec,
  type Neighbor,
} from './reducers/graph';
import { applyHashEvent, createHashSnapshot, locate } from './reducers/hash';
import { clone, deepFreeze } from './snapshot';
import type {
  AuxiliaryKind,
  CellRef,
  CellValue,
  NodeValue,
  Panel,
  PanelEvent,
  PanelKind,
  TreeSide,
  HighlightStyle,
  Reducer,
  SnapshotMap,
  Trace,
  TraceEvent,
  TracedKind,
  HashEntry,
  HashMode,
  HashValue,
} from './trace';

/**
 * The most steps any one run may emit. See `emit` for why there is a ceiling at all.
 */
export const MAX_EVENTS = 20000;

/**
 * Owns the canonical state for one structure kind. Every `emit` runs the
 * event through the kind's reducer, freezes the result, and records both.
 * Algorithms read state through the tracer so the trace cannot drift from
 * what the algorithm computed.
 */
/** Code points of a string, one per character. */
export function codePoints(text: string): number[] {
  return Array.from(text, (ch) => ch.codePointAt(0) ?? 0);
}

export class Tracer<K extends TracedKind> {
  readonly structure: K;
  readonly initial: SnapshotMap[K];
  private readonly reduce: Reducer<K>;
  private readonly events: TraceEvent<K>[] = [];
  private readonly snapshots: SnapshotMap[K][] = [];
  private current: SnapshotMap[K];
  private pendingLine: number | undefined;
  private pendingMessage: string | undefined;
  private finished = false;

  constructor(structure: K, initial: SnapshotMap[K], reduce: Reducer<K>) {
    this.structure = structure;
    this.reduce = reduce;
    this.initial = deepFreeze(clone(initial));
    this.current = this.initial;
  }

  /**
   * Sets the source line for the next emitted event.
   *
   * Arming twice without an event in between is an authoring mistake, and it used to be a silent
   * one: the first line was simply forgotten, so a highlight the author placed never appeared.
   * Across the catalogue that had swallowed 63 sites. `finish()` has always refused a step left
   * pending at the end; this is the same rule applied in the middle of a run.
   */
  line(n: number): this {
    if (this.pendingLine !== undefined) {
      throw new Error(
        `Tracer.line(${String(n)}) called with line ${String(this.pendingLine)} still pending: ` +
          'the earlier step was never emitted. Emit it, or do not arm it.',
      );
    }
    this.pendingLine = n;
    return this;
  }

  /** Sets the narration for the next emitted event. See `line` for why arming twice throws. */
  say(message: string): this {
    if (this.pendingMessage !== undefined) {
      throw new Error(
        `Tracer.say() called with a sentence still pending: "${this.pendingMessage}" was never ` +
          'emitted. Emit it, or do not arm it.',
      );
    }
    this.pendingMessage = message;
    return this;
  }

  /** Current state (frozen). */
  get state(): SnapshotMap[K] {
    return this.current;
  }

  get eventCount(): number {
    return this.events.length;
  }

  emit(event: TraceEvent<K>): void {
    if (this.finished) throw new Error('Tracer.emit() called after finish()');
    // A backstop, not a budget. Run at the top of every declared schema size, the largest trace
    // in the catalogue is bubble sort at 4,438 events, so nothing legitimate comes near this.
    // What does is an input the schema would have refused: every event carries a whole snapshot,
    // so the events grow with the square of the input and the memory with its cube, and a page
    // that would have taken the tab down stops here with something a reader can act on instead.
    if (this.events.length >= MAX_EVENTS) {
      throw new Error(
        `This input is too large to animate: it passed ${String(MAX_EVENTS)} steps. Try a smaller one.`,
      );
    }
    // Clone so freezing the recorded event never freezes arrays the algorithm still owns.
    const full: TraceEvent<K> = clone(event);
    if (this.pendingLine !== undefined && full.line === undefined) full.line = this.pendingLine;
    if (this.pendingMessage !== undefined && full.message === undefined) {
      full.message = this.pendingMessage;
    }
    this.pendingLine = undefined;
    this.pendingMessage = undefined;
    // Reduce from the clone too, so reducers that store payloads by reference never alias caller data.
    this.current = deepFreeze(this.reduce(this.current, full));
    this.events.push(deepFreeze(full));
    this.snapshots.push(this.current);
  }

  finish(): Trace<K> {
    if (this.pendingLine !== undefined || this.pendingMessage !== undefined) {
      throw new Error(
        'Tracer.finish() called with a pending line() or say() that was never emitted',
      );
    }
    this.finished = true;
    return deepFreeze({
      structure: this.structure,
      initial: this.initial,
      events: this.events,
      snapshots: this.snapshots,
    });
  }
}

/** Typed facade for array algorithms. One method per `ArrayEvent` type. */
export class ArrayTracer extends Tracer<'array'> {
  constructor(initial: SnapshotMap['array']) {
    super('array', initial, applyArrayEvent);
  }

  static fromValues(values: readonly number[]): ArrayTracer {
    return new ArrayTracer(createArraySnapshot(values));
  }

  /** String mode: one element per character, holding its code point. */
  static fromString(text: string): ArrayTracer {
    return new ArrayTracer(createArraySnapshot(codePoints(text), { mode: 'chars' }));
  }

  /** The element values read back as a string (string mode). */
  text(): string {
    return String.fromCodePoint(...this.state.elements.map((e) => e.value));
  }

  window(values: readonly number[] | null, offset = 0): void {
    this.emit({ type: 'window', values: values ? [...values] : null, offset });
  }

  highlightWindow(indices: number[], style: HighlightStyle): void {
    this.emit({ type: 'highlightWindow', indices, style });
  }

  get(i: number): number {
    const el = this.state.elements[i];
    if (!el) throw new RangeError(`Array index ${i} out of bounds`);
    return el.value;
  }

  size(): number {
    return this.state.elements.length;
  }

  values(): number[] {
    return this.state.elements.map((e) => e.value);
  }

  compare(i: number, j: number): void {
    this.emit({ type: 'compare', indices: [i, j] });
  }

  swap(i: number, j: number): void {
    this.emit({ type: 'swap', indices: [i, j] });
  }

  set(i: number, value: number): void {
    this.emit({ type: 'set', index: i, value });
  }

  highlight(indices: number[], style: HighlightStyle): void {
    this.emit({ type: 'highlight', indices, style });
  }

  markSorted(indices: number[]): void {
    this.emit({ type: 'markSorted', indices });
  }

  pointer(name: string, index: number | null): void {
    this.emit({ type: 'pointer', name, index });
  }

  range(name: string, from: number, to: number): void {
    this.emit({ type: 'range', name, from, to });
  }

  aux(values: number[] | null): void {
    this.emit({ type: 'aux', values });
  }

  append(value: number): void {
    this.emit({ type: 'append', value });
  }

  removeLast(): void {
    this.emit({ type: 'removeLast' });
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }

  clear(): void {
    this.emit({ type: 'clear' });
  }
}

/** Typed facade for grid algorithms (DP tables, matrices, grid graphs). */
export class GridTracer extends Tracer<'grid'> {
  constructor(initial: SnapshotMap['grid']) {
    super('grid', initial, applyGridEvent);
  }

  static empty(rows: number, cols: number, options?: GridOptions): GridTracer {
    return new GridTracer(createGridSnapshot(rows, cols, options));
  }

  static fromCells(cells: CellValue[][], options?: GridOptions): GridTracer {
    return new GridTracer(gridFromCells(cells, options));
  }

  get rows(): number {
    return this.state.rows;
  }

  get cols(): number {
    return this.state.cols;
  }

  cell(row: number, col: number): CellValue {
    const v = this.state.cells[row]?.[col];
    if (v === undefined) throw new RangeError(`Cell (${row}, ${col}) out of bounds`);
    return v;
  }

  setCell(row: number, col: number, value: CellValue): void {
    this.emit({ type: 'setCell', row, col, value });
  }

  highlightCell(cells: CellRef[], style: HighlightStyle): void {
    this.emit({ type: 'highlightCell', cells, style });
  }

  dependency(target: CellRef, sources: CellRef[]): void {
    this.emit({ type: 'dependency', target, sources });
  }

  pathCell(cells: CellRef[]): void {
    this.emit({ type: 'pathCell', cells });
  }

  pointer(name: string, cell: CellRef | null): void {
    this.emit({ type: 'pointer', name, cell });
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }

  clear(): void {
    this.emit({ type: 'clear' });
  }
}

/** Typed facade for linked lists, stacks, and queues. Nodes are addressed by id. */
export class LinkedTracer extends Tracer<'linked'> {
  private counter: number;
  private readonly prefix: string;

  constructor(initial: SnapshotMap['linked'], idPrefix = 'n') {
    super('linked', initial, applyLinkedEvent);
    this.prefix = idPrefix;
    this.counter = Object.keys(initial.nodes).length;
  }

  static fromValues(values: readonly NodeValue[], options: LinkedOptions = {}): LinkedTracer {
    return new LinkedTracer(createLinkedSnapshot(values, options), options.idPrefix ?? 'n');
  }

  /** The pointer that anchors rendering for this snapshot's mode. */
  get rootPointer(): string {
    return ROOT_POINTER[this.state.mode];
  }

  /** Id the named pointer refers to, or null. */
  at(pointer: string): string | null {
    return this.state.pointers[pointer] ?? null;
  }

  value(id: string): NodeValue {
    const node = this.state.nodes[id];
    if (!node) throw new RangeError(`Unknown node id: ${id}`);
    return node.value;
  }

  nextOf(id: string): string | null {
    if (!(id in this.state.nodes)) throw new RangeError(`Unknown node id: ${id}`);
    return this.state.next[id] ?? null;
  }

  /** Ids in order from the root pointer. */
  chain(): string[] {
    return chainFrom(this.state, this.at(this.rootPointer));
  }

  values(): NodeValue[] {
    return this.chain().map((id) => this.value(id));
  }

  size(): number {
    return Object.keys(this.state.nodes).length;
  }

  /** Creates a detached node and returns its id. */
  createNode(value: NodeValue, id?: string): string {
    const nodeId = id ?? `${this.prefix}${this.counter++}`;
    this.emit({ type: 'createNode', id: nodeId, value });
    return nodeId;
  }

  deleteNode(id: string): void {
    this.emit({ type: 'deleteNode', id });
  }

  link(from: string, to: string | null): void {
    this.emit({ type: 'link', from, to });
  }

  visit(id: string): void {
    this.emit({ type: 'visit', id });
  }

  highlightNode(ids: string[], style: HighlightStyle): void {
    this.emit({ type: 'highlightNode', ids, style });
  }

  highlightEdge(edges: [string, string][], style: HighlightStyle): void {
    this.emit({ type: 'highlightEdge', edges, style });
  }

  setNodeValue(id: string, value: NodeValue): void {
    this.emit({ type: 'setNodeValue', id, value });
  }

  pointer(name: string, id: string | null): void {
    this.emit({ type: 'pointer', name, id });
  }

  layout(ids: string[] | null): void {
    this.emit({ type: 'layout', ids });
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }

  clear(): void {
    this.emit({ type: 'clear' });
  }
}

/** Typed facade for binary trees. Nodes are addressed by id; structure is explicit child slots. */
export class TreeTracer extends Tracer<'tree'> {
  private counter: number;
  private readonly prefix: string;

  constructor(initial: SnapshotMap['tree'], idPrefix = 't') {
    super('tree', initial, applyTreeEvent);
    this.prefix = idPrefix;
    this.counter = Object.keys(initial.nodes).length;
  }

  static empty(options?: TreeOptions): TreeTracer {
    return new TreeTracer(createTreeSnapshot(options));
  }

  /** Starts from a BST built silently from `values` (insertion order, duplicates right). */
  static fromBst(values: readonly NodeValue[], options?: TreeOptions): TreeTracer {
    return new TreeTracer(buildBst(values, options));
  }

  get root(): string | null {
    return this.state.root;
  }

  node(id: string): SnapshotMap['tree']['nodes'][string] {
    const node = this.state.nodes[id];
    if (!node) throw new RangeError(`Unknown node id: ${id}`);
    return node;
  }

  value(id: string): NodeValue {
    return this.node(id).value;
  }

  left(id: string): string | null {
    return this.node(id).left;
  }

  right(id: string): string | null {
    return this.node(id).right;
  }

  child(id: string, side: TreeSide): string | null {
    return this.node(id)[side];
  }

  parentOf(id: string): { parent: string; side: TreeSide } | null {
    return parentOf(this.state, id);
  }

  at(pointer: string): string | null {
    return this.state.pointers[pointer] ?? null;
  }

  height(id: string | null): number {
    return height(this.state, id);
  }

  inorderValues(): NodeValue[] {
    return inorder(this.state);
  }

  ids(): string[] {
    return reachable(this.state);
  }

  size(): number {
    return Object.keys(this.state.nodes).length;
  }

  createNode(value: NodeValue, id?: string): string {
    const nodeId = id ?? `${this.prefix}${this.counter++}`;
    this.emit({ type: 'createNode', id: nodeId, value });
    return nodeId;
  }

  deleteNode(id: string): void {
    this.emit({ type: 'deleteNode', id });
  }

  setChild(parent: string, side: TreeSide, child: string | null): void {
    this.emit({ type: 'setChild', parent, side, child });
  }

  setRoot(id: string | null): void {
    this.emit({ type: 'setRoot', id });
  }

  visit(id: string): void {
    this.emit({ type: 'visit', id });
  }

  highlightNode(ids: string[], style: HighlightStyle): void {
    this.emit({ type: 'highlightNode', ids, style });
  }

  highlightEdge(edges: [string, string][], style: HighlightStyle): void {
    this.emit({ type: 'highlightEdge', edges, style });
  }

  setNodeValue(id: string, value: NodeValue): void {
    this.emit({ type: 'setNodeValue', id, value });
  }

  setNodeMeta(id: string, key: string, value: number | string | null): void {
    this.emit({ type: 'setNodeMeta', id, key, value });
  }

  pointer(name: string, id: string | null): void {
    this.emit({ type: 'pointer', name, id });
  }

  rotate(pivot: string, direction: 'left' | 'right'): void {
    this.emit({ type: 'rotate', pivot, direction });
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }

  clear(): void {
    this.emit({ type: 'clear' });
  }
}

/** Facade for composite structures: several named panels stepped together. */
export class CompositeTracer extends Tracer<'composite'> {
  constructor(initial: SnapshotMap['composite']) {
    super('composite', initial, applyCompositeEvent);
  }

  static of(
    panels: Panel[],
    options?: { direction?: 'row' | 'column'; weights?: number[] },
  ): CompositeTracer {
    return new CompositeTracer(createCompositeSnapshot(panels, options));
  }

  /** Applies one or more panel events as a single step. */
  panels(...events: PanelEvent[]): void {
    this.emit({ type: 'panels', events });
  }

  panel<K extends PanelKind>(name: string, kind: K): SnapshotMap[K] {
    const panel = this.state.panels.find((p) => p.name === name);
    if (!panel) throw new RangeError(`Unknown panel: ${name}`);
    if (panel.kind !== kind) throw new RangeError(`Panel ${name} is ${panel.kind}, not ${kind}`);
    return panel.state as SnapshotMap[K];
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }
}

/** Typed facade for graph algorithms. Nodes and edges are addressed by id. */
export class GraphTracer extends Tracer<'graph'> {
  constructor(initial: SnapshotMap['graph']) {
    super('graph', initial, applyGraphEvent);
  }

  static fromSpec(spec: GraphSpec): GraphTracer {
    return new GraphTracer(createGraphSnapshot(spec));
  }

  get directed(): boolean {
    return this.state.directed;
  }

  ids(): string[] {
    return nodeIds(this.state);
  }

  label(id: string): string {
    const n = this.state.nodes[id];
    if (!n) throw new RangeError(`Unknown node id: ${id}`);
    return n.label;
  }

  neighbors(id: string): Neighbor[] {
    return neighbors(this.state, id);
  }

  edgeBetween(a: string, b: string): string | null {
    return edgeBetween(this.state, a, b)?.id ?? null;
  }

  weight(edgeId: string): number {
    const e = this.state.edges[edgeId];
    if (!e) throw new RangeError(`Unknown edge id: ${edgeId}`);
    return e.weight ?? 1;
  }

  edgeIds(): string[] {
    return Object.keys(this.state.edges);
  }

  at(pointer: string): string | null {
    return this.state.pointers[pointer] ?? null;
  }

  addNode(id: string, label = id, pos?: { x: number; y: number } | null): void {
    this.emit({ type: 'addNode', id, label, pos: pos ?? null });
  }

  removeNode(id: string): void {
    this.emit({ type: 'removeNode', id });
  }

  addEdge(id: string, from: string, to: string, weight?: number | null): void {
    this.emit({ type: 'addEdge', id, from, to, weight: weight ?? null });
  }

  removeEdge(id: string): void {
    this.emit({ type: 'removeEdge', id });
  }

  setEdgeWeight(id: string, weight: number | null): void {
    this.emit({ type: 'setEdgeWeight', id, weight });
  }

  visit(id: string): void {
    this.emit({ type: 'visit', id });
  }

  highlightNode(ids: string[], style: HighlightStyle): void {
    this.emit({ type: 'highlightNode', ids, style });
  }

  highlightEdge(ids: string[], style: HighlightStyle): void {
    this.emit({ type: 'highlightEdge', ids, style });
  }

  setNodeMeta(id: string, key: string, value: number | string | null): void {
    this.emit({ type: 'setNodeMeta', id, key, value });
  }

  pointer(name: string, id: string | null): void {
    this.emit({ type: 'pointer', name, id });
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }

  clear(): void {
    this.emit({ type: 'clear' });
  }
}

export class HashTracer extends Tracer<'hash'> {
  constructor(initial: SnapshotMap['hash']) {
    super('hash', initial, applyHashEvent);
  }

  static empty(capacity: number, mode: HashMode = 'chaining'): HashTracer {
    return new HashTracer(createHashSnapshot(capacity, mode));
  }

  get capacity(): number {
    return this.state.capacity;
  }

  get size(): number {
    return this.state.size;
  }

  get mode(): HashMode {
    return this.state.mode;
  }

  /** Entries in a bucket, in insertion order. */
  bucket(slot: number): readonly HashEntry[] {
    const chain = this.state.buckets[slot];
    if (!chain) throw new RangeError(`Slot ${slot} out of bounds`);
    return chain;
  }

  /** Open addressing: true when the slot holds a tombstone. */
  isTombstone(slot: number): boolean {
    return this.state.tombstones[slot] ?? false;
  }

  /** Where a key lives, or null. */
  find(key: string): { slot: number; index: number } | null {
    return locate(this.state, key);
  }

  /** Every entry with its slot, bucket by bucket. */
  entries(): { slot: number; entry: HashEntry }[] {
    return this.state.buckets.flatMap((chain, slot) => chain.map((entry) => ({ slot, entry })));
  }

  insert(slot: number, key: string, value?: HashValue): void {
    this.emit({ type: 'insert', slot, key, value });
  }

  remove(slot: number, key: string): void {
    this.emit({ type: 'remove', slot, key });
  }

  setValue(slot: number, key: string, value: HashValue): void {
    this.emit({ type: 'setValue', slot, key, value });
  }

  probe(slots: number[]): void {
    this.emit({ type: 'probe', slots });
  }

  highlightSlot(slots: number[], style: HighlightStyle): void {
    this.emit({ type: 'highlightSlot', slots, style });
  }

  highlightEntry(keys: string[], style: HighlightStyle): void {
    this.emit({ type: 'highlightEntry', keys, style });
  }

  pointer(name: string, slot: number | null): void {
    this.emit({ type: 'pointer', name, slot });
  }

  resize(capacity: number): void {
    this.emit({ type: 'resize', capacity });
  }

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
  }

  /**
   * Names the place in the algorithm this step begins: 'gap 7', 'runs of 2', 'size 3'. Only a
   * phase is drawn as a tick under the scrubber, so emit one where a reader scrubbing to that
   * point would want to know where they have landed — two to eight over a run, each naming
   * somewhere rather than something. `note` above is for everything else and is drawn nowhere.
   */
  phase(text: string): void {
    this.emit({ type: 'note', text, phase: true });
  }

  clear(): void {
    this.emit({ type: 'clear' });
  }
}
