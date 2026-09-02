import { applyArrayEvent, createArraySnapshot } from './reducers/array';
import {
  applyGridEvent,
  createGridSnapshot,
  gridFromCells,
  type GridOptions,
} from './reducers/grid';
import { clone, deepFreeze } from './snapshot';
import type {
  AuxiliaryKind,
  CellRef,
  CellValue,
  HighlightStyle,
  Reducer,
  SnapshotMap,
  Trace,
  TraceEvent,
  TracedKind,
} from './trace';

/**
 * Owns the canonical state for one structure kind. Every `emit` runs the
 * event through the kind's reducer, freezes the result, and records both.
 * Algorithms read state through the tracer so the trace cannot drift from
 * what the algorithm computed.
 */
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

  /** Sets the source line for the next emitted event. */
  line(n: number): this {
    this.pendingLine = n;
    return this;
  }

  /** Sets the narration for the next emitted event. */
  say(message: string): this {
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

  auxiliary(name: string, kind: AuxiliaryKind, state: unknown): void {
    this.emit({ type: 'auxiliary', name, kind, state });
  }

  note(text: string): void {
    this.emit({ type: 'note', text });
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

  clear(): void {
    this.emit({ type: 'clear' });
  }
}
