/**
 * Core trace types. An algorithm runs once and produces a `Trace`: a list of
 * events plus one immutable snapshot of the structure after each event. The
 * playback controller only moves a cursor over this list; it never re-runs
 * the algorithm.
 */

export type StructureKind = 'array' | 'linked' | 'tree' | 'graph' | 'grid' | 'hash' | 'composite';

export type HighlightStyle =
  'active' | 'compare' | 'swap' | 'sorted' | 'visited' | 'path' | 'found' | 'error' | 'muted';

/** Fields every event may carry, regardless of structure kind. */
export interface BaseEvent {
  /** 1-based line in the displayed `source.ts` that this step executes. */
  line?: number;
  /** Plain-language narration for this step. */
  message?: string;
  /** Playback duration multiplier. Defaults per event type; see playback.ts. */
  duration?: number;
  /** Reserved: a minor event may be skipped when stepping (not scrubbing). */
  minor?: boolean;
}

export type AuxiliaryKind = 'queue' | 'stack' | 'set' | 'map' | 'array';

/** Events available to every structure kind. */
export type CommonEvent =
  | { type: 'auxiliary'; name: string; kind: AuxiliaryKind; state: unknown }
  /**
   * A marker on a step. `phase` means it names a place in the algorithm — a gap, a pass, a size —
   * rather than a thing that just happened, and only those are drawn as ticks under the scrubber.
   * The distinction cannot be inferred: a step marker that happens to fire two or three times in
   * a run looks exactly like a phase structure from the outside, which is how 18 pages came to
   * show an axis reading 'skip | done' on some inputs and nothing on others.
   */
  | { type: 'note'; text: string; phase?: true }
  | { type: 'clear' };

export type ArrayEvent =
  | { type: 'compare'; indices: [number, number] }
  | { type: 'swap'; indices: [number, number] }
  | { type: 'set'; index: number; value: number }
  | { type: 'highlight'; indices: number[]; style: HighlightStyle }
  | { type: 'markSorted'; indices: number[] }
  | { type: 'pointer'; name: string; index: number | null }
  | { type: 'range'; name: string; from: number; to: number }
  | { type: 'aux'; values: number[] | null }
  /** String mode: a pattern window drawn under the text, starting at `offset`. Null hides it. */
  | { type: 'window'; values: number[] | null; offset: number }
  /** String mode: persistent highlight on window positions, replaced per style. */
  | { type: 'highlightWindow'; indices: number[]; style: HighlightStyle }
  /** Adds an element at the end with a fresh id. */
  | { type: 'append'; value: number }
  /** Removes the last element. */
  | { type: 'removeLast' }
  | CommonEvent;

export interface ArrayElement {
  /** Stable identity so renderers can animate a swap as movement. */
  id: string;
  value: number;
}

export interface AuxiliaryState {
  kind: AuxiliaryKind;
  state: unknown;
}

export type ArrayMode = 'bars' | 'chars';

export interface ArraySnapshot {
  /** `bars` draws values as bar heights; `chars` draws each value as the character with that code point. */
  mode: ArrayMode;
  elements: ArrayElement[];
  /** String mode pattern window: values are code points, `offset` is the text index under which it starts. */
  window: { values: number[]; offset: number } | null;
  windowHighlights: { indices: number[]; style: HighlightStyle }[];
  /** Counter for ids of appended elements. */
  nextId: number;
  /** Named auxiliary array (for example merge sort's scratch buffer). */
  aux: number[] | null;
  pointers: Record<string, number>;
  ranges: Record<string, [number, number]>;
  /** Indices that are in their final position. */
  sorted: number[];
  /** Persistent highlights set by `highlight` events, cleared by `clear`. */
  highlights: { indices: number[]; style: HighlightStyle }[];
  auxiliary: Record<string, AuxiliaryState>;
}

export type NodeValue = number | string;
export type LinkedMode = 'list' | 'stack' | 'queue';

/** Events for linked lists, stacks, and queues. Nodes are addressed by stable ids, never positions. */
export type LinkedEvent =
  | { type: 'createNode'; id: string; value: NodeValue }
  | { type: 'deleteNode'; id: string }
  /** Sets `next[from] = to`. `to` null clears the link. */
  | { type: 'link'; from: string; to: string | null }
  | { type: 'visit'; id: string }
  | { type: 'highlightNode'; ids: string[]; style: HighlightStyle }
  | { type: 'highlightEdge'; edges: [string, string][]; style: HighlightStyle }
  | { type: 'setNodeValue'; id: string; value: NodeValue }
  | { type: 'pointer'; name: string; id: string | null }
  /** Fixes the render order so nodes stay put while links change (for example during reverse). Null restores chain order. */
  | { type: 'layout'; ids: string[] | null }
  | CommonEvent;

export interface LinkedNode {
  id: string;
  value: NodeValue;
}

export interface LinkedSnapshot {
  mode: LinkedMode;
  doubly: boolean;
  circular: boolean;
  nodes: Record<string, LinkedNode>;
  /** Successor links. Every node has an entry; null means no successor. */
  next: Record<string, string | null>;
  /** Named pointers to node ids. `head` is the render root (`top` for stacks, `front` for queues). */
  pointers: Record<string, string>;
  /** Explicit render order; when null the renderer walks `next` from the root pointer. */
  layout: string[] | null;
  visited: string[];
  highlights: { ids: string[]; style: HighlightStyle }[];
  edgeHighlights: { edges: [string, string][]; style: HighlightStyle }[];
  auxiliary: Record<string, AuxiliaryState>;
}

export type TreeSide = 'left' | 'right';

/** Events for binary trees. Structure is explicit parent → child slots, so rotations are a few `setChild` calls. */
export type TreeEvent =
  | { type: 'createNode'; id: string; value: NodeValue }
  /** Removes the node and every reference to it (parent slot, root, pointers, highlights). */
  | { type: 'deleteNode'; id: string }
  | { type: 'setChild'; parent: string; side: TreeSide; child: string | null }
  | { type: 'setRoot'; id: string | null }
  | { type: 'visit'; id: string }
  | { type: 'highlightNode'; ids: string[]; style: HighlightStyle }
  | { type: 'highlightEdge'; edges: [string, string][]; style: HighlightStyle }
  | { type: 'setNodeValue'; id: string; value: NodeValue }
  /** Small label next to a node, for example a balance factor or height. Null removes it. */
  | { type: 'setNodeMeta'; id: string; key: string; value: number | string | null }
  | { type: 'pointer'; name: string; id: string | null }
  /** Marker for narration and highlighting; the structural change is expressed with `setChild`. */
  | { type: 'rotate'; pivot: string; direction: 'left' | 'right' }
  | CommonEvent;

export interface TreeNode {
  id: string;
  value: NodeValue;
  left: string | null;
  right: string | null;
  meta: Record<string, number | string>;
}

export interface TreeSnapshot {
  root: string | null;
  nodes: Record<string, TreeNode>;
  pointers: Record<string, string>;
  visited: string[];
  highlights: { ids: string[]; style: HighlightStyle }[];
  edgeHighlights: { edges: [string, string][]; style: HighlightStyle }[];
  /** Draw faint placeholders for empty child slots (useful for insert demos). */
  showNullSlots: boolean;
  auxiliary: Record<string, AuxiliaryState>;
}

export type PanelKind = 'array' | 'grid' | 'linked' | 'tree' | 'graph';

/** One event addressed to a named panel of a composite structure. */
export type PanelEvent = {
  [K in PanelKind]: { name: string; kind: K; event: EventMap[K] };
}[PanelKind];

/** Composite events apply a batch of panel events as one step. */
export type CompositeEvent = { type: 'panels'; events: PanelEvent[] } | CommonEvent;

export type Panel = {
  [K in PanelKind]: { name: string; kind: K; title: string; state: SnapshotMap[K] };
}[PanelKind];

export interface CompositeSnapshot {
  direction: 'row' | 'column';
  /** Relative widths (row) or heights (column), one per panel. */
  weights: number[];
  panels: Panel[];
  auxiliary: Record<string, AuxiliaryState>;
}

export interface GraphNode {
  id: string;
  label: string;
  /** Optional fixed position in unit coordinates (0..1). Renderers run a force layout when absent. */
  pos: { x: number; y: number } | null;
  meta: Record<string, number | string>;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  weight: number | null;
}

/** Events for graphs. Nodes and edges are addressed by stable ids. */
export type GraphEvent =
  | { type: 'addNode'; id: string; label: string; pos?: { x: number; y: number } | null }
  /** Removes the node and every incident edge. */
  | { type: 'removeNode'; id: string }
  | { type: 'addEdge'; id: string; from: string; to: string; weight?: number | null }
  | { type: 'removeEdge'; id: string }
  | { type: 'setEdgeWeight'; id: string; weight: number | null }
  | { type: 'visit'; id: string }
  | { type: 'highlightNode'; ids: string[]; style: HighlightStyle }
  | { type: 'highlightEdge'; ids: string[]; style: HighlightStyle }
  /** Small label next to a node (distance, discovery time, color). Null removes it. */
  | { type: 'setNodeMeta'; id: string; key: string; value: number | string | null }
  | { type: 'pointer'; name: string; id: string | null }
  | CommonEvent;

export interface GraphSnapshot {
  directed: boolean;
  weighted: boolean;
  nodes: Record<string, GraphNode>;
  edges: Record<string, GraphEdge>;
  pointers: Record<string, string>;
  visited: string[];
  highlights: { ids: string[]; style: HighlightStyle }[];
  edgeHighlights: { ids: string[]; style: HighlightStyle }[];
  auxiliary: Record<string, AuxiliaryState>;
}

export type CellValue = number | string | null;
export type CellRef = [row: number, col: number];

export type GridEvent =
  | { type: 'setCell'; row: number; col: number; value: CellValue }
  | { type: 'highlightCell'; cells: CellRef[]; style: HighlightStyle }
  /** Transient arrows from `sources` to `target`; read from the event, not the snapshot. */
  | { type: 'dependency'; target: CellRef; sources: CellRef[] }
  | { type: 'pathCell'; cells: CellRef[] }
  | { type: 'pointer'; name: string; cell: CellRef | null }
  | CommonEvent;

export interface GridSnapshot {
  rows: number;
  cols: number;
  cells: CellValue[][];
  rowLabels: string[] | null;
  colLabels: string[] | null;
  highlights: { cells: CellRef[]; style: HighlightStyle }[];
  /** Cells on the reconstructed solution path, in order. */
  path: CellRef[];
  pointers: Record<string, CellRef>;
  auxiliary: Record<string, AuxiliaryState>;
}

export type HashMode = 'chaining' | 'open';
export type HashValue = number | string | null;

export interface HashEntry {
  key: string;
  value: HashValue;
}

/** Events for hash tables: chained buckets, or open-addressing slots with tombstones. */
export type HashEvent =
  /** Appends to the bucket's chain (chaining) or fills an empty or tombstoned slot (open). */
  | { type: 'insert'; slot: number; key: string; value?: HashValue }
  /** Removes the key from its bucket; in open mode the slot becomes a tombstone. */
  | { type: 'remove'; slot: number; key: string }
  | { type: 'setValue'; slot: number; key: string; value: HashValue }
  /** Transient probe sequence drawn as arrows between slots; read from the event, not the snapshot. */
  | { type: 'probe'; slots: number[] }
  | { type: 'highlightSlot'; slots: number[]; style: HighlightStyle }
  | { type: 'highlightEntry'; keys: string[]; style: HighlightStyle }
  | { type: 'pointer'; name: string; slot: number | null }
  /** Replaces the table with an empty one of the new capacity (the algorithm re-inserts). */
  | { type: 'resize'; capacity: number }
  | CommonEvent;

export interface HashSnapshot {
  mode: HashMode;
  capacity: number;
  /** One chain per bucket; in open mode each slot holds at most one entry. */
  buckets: HashEntry[][];
  /** Open addressing only: slots whose entry was removed and still count as occupied for probing. */
  tombstones: boolean[];
  size: number;
  highlights: { slots: number[]; style: HighlightStyle }[];
  entryHighlights: { keys: string[]; style: HighlightStyle }[];
  pointers: Record<string, number>;
  auxiliary: Record<string, AuxiliaryState>;
}

/**
 * Per-kind event and snapshot maps.
 */
export interface EventMap {
  array: ArrayEvent;
  grid: GridEvent;
  linked: LinkedEvent;
  tree: TreeEvent;
  composite: CompositeEvent;
  graph: GraphEvent;
  hash: HashEvent;
}

export interface SnapshotMap {
  array: ArraySnapshot;
  grid: GridSnapshot;
  linked: LinkedSnapshot;
  tree: TreeSnapshot;
  composite: CompositeSnapshot;
  graph: GraphSnapshot;
  hash: HashSnapshot;
}

/** Structure kinds that have an event and snapshot type defined. */
export type TracedKind = keyof EventMap;

export type TraceEvent<K extends TracedKind> = EventMap[K] & BaseEvent;

export interface Trace<K extends TracedKind = TracedKind> {
  structure: K;
  /** State before any event. */
  initial: SnapshotMap[K];
  events: TraceEvent<K>[];
  /** `snapshots[i]` is the state after `events[i]`. Same length as `events`. */
  snapshots: SnapshotMap[K][];
}

/** Pure state transition for one structure kind. Must not mutate `state`. */
export type Reducer<K extends TracedKind> = (
  state: SnapshotMap[K],
  event: EventMap[K],
) => SnapshotMap[K];
