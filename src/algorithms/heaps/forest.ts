import type { GraphSpec } from '@/engine/reducers/graph';
import type { AuxiliaryKind, HighlightStyle } from '@/engine/trace';
import { GraphTracer } from '@/engine/tracer';

/**
 * A forest of rooted trees drawn on the graph renderer.
 *
 * The array-backed tree renderer holds one complete binary tree in an array, which a binomial,
 * pairing or Fibonacci heap is not: those are forests of trees of unequal shape. The established
 * substitute is the graph renderer with a computed `pos` on every node, and this class owns that
 * layout so the three pages share one set of rules:
 *
 * - **A node's column never changes.** Columns come from the shape the forest ends in, so a link
 *   or a cut moves a subtree up or down but never sideways, and every edge joins two adjacent
 *   rows — which is also why an edge can never pass through a third node.
 * - **A node's row is its depth.** `pos` is fixed at `addNode`, so a node that changes depth has
 *   to be removed and added again; `shift` does that for a whole subtree and puts back the edges,
 *   highlights, labels and pointers the removal stripped.
 */
const X_MIN = 0.06;
const X_MAX = 0.94;
const Y_MIN = 0.12;
const Y_MAX = 0.88;

export interface Placed {
  id: string;
  label: string;
  col: number;
  row: number;
}

type MetaValue = number | string;

export class Forest {
  readonly t: GraphTracer;
  private readonly cols: number;
  private readonly rows: number;
  private readonly label = new Map<string, string>();
  private readonly col = new Map<string, number>();
  private readonly row = new Map<string, number>();
  private readonly kids = new Map<string, string[]>();
  private readonly up = new Map<string, string | null>();
  private readonly edgeOf = new Map<string, string>();
  private readonly groups = new Map<HighlightStyle, string[]>();
  private readonly meta = new Map<string, Map<string, MetaValue>>();
  private readonly pointers = new Map<string, string>();
  private edgeCounter = 0;

  /**
   * @param nodes every node that will ever be drawn that exists at step zero
   * @param edges parent-to-child pairs already in place
   * @param cols one past the largest column any node will occupy
   * @param rows one past the deepest row any node will occupy
   */
  constructor(
    nodes: readonly Placed[],
    edges: readonly [string, string][],
    cols: number,
    rows: number,
  ) {
    this.cols = Math.max(1, cols);
    this.rows = Math.max(1, rows);
    for (const n of nodes) {
      this.label.set(n.id, n.label);
      this.col.set(n.id, n.col);
      this.row.set(n.id, n.row);
      this.kids.set(n.id, []);
      this.up.set(n.id, null);
    }
    const spec: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: nodes.map((n) => ({ id: n.id, label: n.label, pos: this.at(n.col, n.row) })),
      edges: edges.map(([from, to]) => ({ from, to })),
    };
    edges.forEach(([from, to], i) => {
      this.edgeOf.set(to, `e${i}`);
      this.up.set(to, from);
      this.kids.set(from, [...(this.kids.get(from) ?? []), to]);
    });
    this.edgeCounter = edges.length;
    this.t = GraphTracer.fromSpec(spec);
  }

  private at(col: number, row: number): { x: number; y: number } {
    const x =
      this.cols <= 1 ? (X_MIN + X_MAX) / 2 : X_MIN + ((X_MAX - X_MIN) * col) / (this.cols - 1);
    const y =
      this.rows <= 1 ? (Y_MIN + Y_MAX) / 2 : Y_MIN + ((Y_MAX - Y_MIN) * row) / (this.rows - 1);
    return { x, y };
  }

  rowOf(id: string): number {
    return this.row.get(id) ?? 0;
  }

  colOf(id: string): number {
    return this.col.get(id) ?? 0;
  }

  parentOf(id: string): string | null {
    return this.up.get(id) ?? null;
  }

  childrenOf(id: string): string[] {
    return [...(this.kids.get(id) ?? [])];
  }

  /** The node and every descendant, parents before children. */
  subtree(id: string): string[] {
    const out: string[] = [];
    const walk = (at: string): void => {
      out.push(at);
      for (const kid of this.kids.get(at) ?? []) walk(kid);
    };
    walk(id);
    return out;
  }

  /** Ids of every node still drawn, in column then row order. */
  ids(): string[] {
    return [...this.col.keys()];
  }

  /** Adds a fresh root at a fixed column, drawn at row zero. */
  addRoot(id: string, label: string, col: number): void {
    this.label.set(id, label);
    this.col.set(id, col);
    this.row.set(id, 0);
    this.kids.set(id, []);
    this.up.set(id, null);
    this.t.addNode(id, label, this.at(col, 0));
  }

  /** Adds a node straight into its place under `parent`, with no move to undo afterwards. */
  addChild(parent: string, id: string, label: string, col: number): void {
    const row = this.rowOf(parent) + 1;
    this.label.set(id, label);
    this.col.set(id, col);
    this.row.set(id, row);
    this.kids.set(id, []);
    this.up.set(id, parent);
    this.t.addNode(id, label, this.at(col, row));
    const edgeId = `k${this.edgeCounter++}`;
    this.t.addEdge(edgeId, parent, id);
    this.edgeOf.set(id, edgeId);
    this.kids.set(parent, [...(this.kids.get(parent) ?? []), id]);
  }

  /**
   * Removes a root in one event — which takes its edges with it — and lifts each of its children,
   * with everything under them, to the root row. Returns the children in order.
   */
  deleteRoot(id: string): string[] {
    const children = this.childrenOf(id);
    this.t.removeNode(id);
    for (const child of children) {
      this.up.set(child, null);
      this.edgeOf.delete(child);
    }
    this.forget(id);
    for (const child of children) this.shift(child, -this.rowOf(child));
    return children;
  }

  private forget(id: string): void {
    const parent = this.up.get(id) ?? null;
    if (parent !== null) {
      this.kids.set(
        parent,
        (this.kids.get(parent) ?? []).filter((k) => k !== id),
      );
    }
    this.label.delete(id);
    this.col.delete(id);
    this.row.delete(id);
    this.kids.delete(id);
    this.up.delete(id);
    this.edgeOf.delete(id);
    for (const [style, ids] of this.groups)
      this.groups.set(
        style,
        ids.filter((x) => x !== id),
      );
    this.meta.delete(id);
    for (const [name, target] of this.pointers) if (target === id) this.pointers.delete(name);
  }

  /** Drops a node with no children, and everything the drawing held about it. */
  removeLeaf(id: string): void {
    this.t.removeNode(id);
    this.forget(id);
  }

  /**
   * Makes `child` — which must be a root — a child of `parent`. The subtree moves down to sit one
   * row under its new parent first, so the edge is added once and stays.
   */
  attach(parent: string, child: string): void {
    this.shift(child, this.rowOf(parent) + 1 - this.rowOf(child));
    const id = `k${this.edgeCounter++}`;
    this.t.addEdge(id, parent, child);
    this.edgeOf.set(child, id);
    this.up.set(child, parent);
    this.kids.set(parent, [...(this.kids.get(parent) ?? []), child]);
  }

  /**
   * Cuts `child` loose from its parent and lifts its subtree to the root row. `toCol` slides the
   * subtree sideways as well, keeping the offsets inside it, so a cut tree can land in a column of
   * its own instead of straddling the tree it came out of.
   */
  detach(child: string, toCol?: number): void {
    const parent = this.up.get(child) ?? null;
    const edge = this.edgeOf.get(child);
    if (edge !== undefined) this.t.removeEdge(edge);
    this.edgeOf.delete(child);
    this.up.set(child, null);
    if (parent !== null) {
      this.kids.set(
        parent,
        (this.kids.get(parent) ?? []).filter((k) => k !== child),
      );
    }
    const dx = toCol === undefined ? 0 : toCol - this.colOf(child);
    this.move(child, dx, -this.rowOf(child));
  }

  /**
   * Moves a whole subtree `delta` rows. `pos` is fixed at `addNode`, so each node is removed and
   * added again; the internal edges, highlights, labels and pointers the removal stripped are put
   * back afterwards. The subtree root must have no parent, so no edge outside the subtree is lost.
   */
  shift(root: string, delta: number): void {
    this.move(root, 0, delta);
  }

  /** As `shift`, but the subtree may slide sideways too. */
  move(root: string, dCol: number, dRow: number): void {
    if (dCol === 0 && dRow === 0) return;
    const moved = this.subtree(root);
    const set = new Set(moved);
    for (const id of [...moved].reverse()) this.t.removeNode(id);
    for (const id of moved) {
      const row = (this.row.get(id) ?? 0) + dRow;
      const col = (this.col.get(id) ?? 0) + dCol;
      this.row.set(id, row);
      this.col.set(id, col);
      this.t.addNode(id, this.label.get(id) ?? id, this.at(col, row));
    }
    for (const id of moved) {
      const parent = this.up.get(id) ?? null;
      if (parent === null || !set.has(parent)) continue;
      const edgeId = `k${this.edgeCounter++}`;
      this.t.addEdge(edgeId, parent, id);
      this.edgeOf.set(id, edgeId);
    }
    for (const [style, ids] of this.groups) {
      if (ids.some((id) => set.has(id))) this.t.highlightNode([...ids], style);
    }
    for (const id of moved) {
      for (const [key, value] of this.meta.get(id) ?? []) this.t.setNodeMeta(id, key, value);
    }
    for (const [name, target] of this.pointers) {
      if (set.has(target)) this.t.pointer(name, target);
    }
  }

  /**
   * Changes the text drawn in a node. There is no graph event that rewrites a label in place, so
   * the new text is recorded here and appears the next time the node moves — which on these pages
   * is always the very next step, since a key only changes just before its subtree is cut loose.
   */
  relabel(id: string, text: string): void {
    this.label.set(id, text);
  }

  /** Replaces the highlight group for `style`, and remembers it across moves. */
  mark(ids: readonly string[], style: HighlightStyle): void {
    this.groups.set(style, [...ids]);
    this.t.highlightNode([...ids], style);
  }

  /** The ids currently marked with `style`. */
  marked(style: HighlightStyle): string[] {
    return [...(this.groups.get(style) ?? [])];
  }

  setMeta(id: string, key: string, value: MetaValue | null): void {
    const own = this.meta.get(id) ?? new Map<string, MetaValue>();
    if (value === null) own.delete(key);
    else own.set(key, value);
    this.meta.set(id, own);
    this.t.setNodeMeta(id, key, value);
  }

  point(name: string, id: string | null): void {
    if (id === null) this.pointers.delete(name);
    else this.pointers.set(name, id);
    this.t.pointer(name, id);
  }

  /** The edge id joining a node to its parent, or null when it is a root. */
  edgeAbove(id: string): string | null {
    return this.edgeOf.get(id) ?? null;
  }

  aux(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.t.auxiliary(name, kind, state);
  }
}
