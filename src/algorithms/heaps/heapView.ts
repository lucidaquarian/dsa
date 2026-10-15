import { createArraySnapshot } from '@/engine/reducers/array';
import { applyTreeEvent, createTreeSnapshot } from '@/engine/reducers/tree';
import { CompositeTracer } from '@/engine/tracer';
import type { HighlightStyle, Panel, PanelEvent, Trace, TreeSnapshot } from '@/engine/trace';

export const ARRAY_PANEL = 'heap';
export const TREE_PANEL = 'tree';

const nodeId = (i: number) => `h${i}`;

/** Implicit binary tree over array indices: node i has children 2i+1 and 2i+2. */
export function treeFromArray(values: readonly number[]): TreeSnapshot {
  let s = createTreeSnapshot();
  values.forEach((value, i) => {
    s = applyTreeEvent(s, { type: 'createNode', id: nodeId(i), value });
    if (i === 0) s = applyTreeEvent(s, { type: 'setRoot', id: nodeId(0) });
    else
      s = applyTreeEvent(s, {
        type: 'setChild',
        parent: nodeId(Math.floor((i - 1) / 2)),
        side: i % 2 === 1 ? 'left' : 'right',
        child: nodeId(i),
      });
  });
  return s;
}

/**
 * A heap shown as its array and its implicit tree at once. Every operation
 * emits one composite step that updates both panels together.
 */
export class HeapView {
  readonly t: CompositeTracer;
  /** Number of array elements mirrored in the tree (heap sort shrinks this). */
  private treeSize: number;

  constructor(values: readonly number[]) {
    const panels: Panel[] = [
      { name: ARRAY_PANEL, kind: 'array', title: 'Array', state: createArraySnapshot(values) },
      { name: TREE_PANEL, kind: 'tree', title: 'Tree view', state: treeFromArray(values) },
    ];
    this.t = CompositeTracer.of(panels, { weights: [2, 3] });
    this.treeSize = values.length;
  }

  line(n: number): this {
    this.t.line(n);
    return this;
  }

  say(message: string): this {
    this.t.say(message);
    return this;
  }

  size(): number {
    return this.t.panel(ARRAY_PANEL, 'array').elements.length;
  }

  get(i: number): number {
    const el = this.t.panel(ARRAY_PANEL, 'array').elements[i];
    if (!el) throw new RangeError(`Heap index ${i} out of bounds`);
    return el.value;
  }

  values(): number[] {
    return this.t.panel(ARRAY_PANEL, 'array').elements.map((e) => e.value);
  }

  private arr(event: PanelEvent['event'] & { type: string }): PanelEvent {
    return { name: ARRAY_PANEL, kind: 'array', event: event as never };
  }

  private tree(event: PanelEvent['event'] & { type: string }): PanelEvent {
    return { name: TREE_PANEL, kind: 'tree', event: event as never };
  }

  private inTree(i: number): boolean {
    return i < this.treeSize;
  }

  compare(i: number, j: number): void {
    const ids = [i, j].filter((k) => this.inTree(k)).map(nodeId);
    this.t.panels(
      this.arr({ type: 'compare', indices: [i, j] }),
      this.tree({ type: 'highlightNode', ids, style: 'compare' }),
    );
  }

  swap(i: number, j: number): void {
    const vi = this.get(i);
    const vj = this.get(j);
    const events: PanelEvent[] = [this.arr({ type: 'swap', indices: [i, j] })];
    if (this.inTree(i)) events.push(this.tree({ type: 'setNodeValue', id: nodeId(i), value: vj }));
    if (this.inTree(j)) events.push(this.tree({ type: 'setNodeValue', id: nodeId(j), value: vi }));
    events.push(
      this.tree({
        type: 'highlightNode',
        ids: [i, j].filter((k) => this.inTree(k)).map(nodeId),
        style: 'swap',
      }),
    );
    this.t.panels(...events);
  }

  pointer(name: string, i: number | null): void {
    this.t.panels(
      this.arr({ type: 'pointer', name, index: i }),
      this.tree({ type: 'pointer', name, id: i !== null && this.inTree(i) ? nodeId(i) : null }),
    );
  }

  highlight(indices: number[], style: HighlightStyle): void {
    this.t.panels(
      this.arr({ type: 'highlight', indices, style }),
      this.tree({
        type: 'highlightNode',
        ids: indices.filter((k) => this.inTree(k)).map(nodeId),
        style,
      }),
    );
  }

  markSorted(indices: number[]): void {
    this.t.panels(this.arr({ type: 'markSorted', indices }));
  }

  /** Appends to the array and adds the matching tree node under its parent. */
  append(value: number): void {
    const i = this.size();
    const events: PanelEvent[] = [
      this.arr({ type: 'append', value }),
      this.tree({ type: 'createNode', id: nodeId(i), value }),
    ];
    if (i === 0) events.push(this.tree({ type: 'setRoot', id: nodeId(0) }));
    else {
      events.push(
        this.tree({
          type: 'setChild',
          parent: nodeId(Math.floor((i - 1) / 2)),
          side: i % 2 === 1 ? 'left' : 'right',
          child: nodeId(i),
        }),
      );
    }
    this.treeSize = i + 1;
    this.t.panels(...events);
  }

  /** Removes the last element from both panels. */
  removeLast(): void {
    const i = this.size() - 1;
    if (i < 0) throw new RangeError('removeLast on an empty heap');
    const events: PanelEvent[] = [this.arr({ type: 'removeLast' })];
    if (this.inTree(i)) events.push(this.tree({ type: 'deleteNode', id: nodeId(i) }));
    this.treeSize = Math.min(this.treeSize, i);
    this.t.panels(...events);
  }

  /** Drops the last tree node only, leaving the array element in place (heap sort's sorted tail). */
  shrinkTree(): void {
    const i = this.treeSize - 1;
    if (i < 0) return;
    this.treeSize = i;
    this.t.panels(this.tree({ type: 'deleteNode', id: nodeId(i) }));
  }

  clear(): void {
    this.t.panels(this.arr({ type: 'clear' }), this.tree({ type: 'clear' }));
  }

  aux(name: string, state: unknown): void {
    this.t.auxiliary(name, 'array', state);
  }

  note(text: string): void {
    this.t.note(text);
  }

  /** Passed through for the same reason as `note`: see `Tracer.phase`. */
  phase(text: string): void {
    this.t.phase(text);
  }

  finish(): Trace<'composite'> {
    return this.t.finish();
  }
}
