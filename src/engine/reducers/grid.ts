import type { CellRef, CellValue, GridEvent, GridSnapshot } from '../trace';

export interface GridOptions {
  rowLabels?: string[];
  colLabels?: string[];
  fill?: CellValue;
}

export function createGridSnapshot(
  rows: number,
  cols: number,
  options: GridOptions = {},
): GridSnapshot {
  if (rows < 0 || cols < 0) throw new RangeError('Grid dimensions must be non-negative');
  return {
    rows,
    cols,
    cells: Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => options.fill ?? null),
    ),
    rowLabels: options.rowLabels ? options.rowLabels.slice() : null,
    colLabels: options.colLabels ? options.colLabels.slice() : null,
    highlights: [],
    path: [],
    pointers: {},
    auxiliary: {},
  };
}

export function gridFromCells(cells: CellValue[][], options: GridOptions = {}): GridSnapshot {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  for (const row of cells) {
    if (row.length !== cols) throw new RangeError('All grid rows must have the same length');
  }
  return { ...createGridSnapshot(rows, cols, options), cells: cells.map((r) => r.slice()) };
}

function assertCell(state: GridSnapshot, [row, col]: CellRef): void {
  if (
    !Number.isInteger(row) ||
    !Number.isInteger(col) ||
    row < 0 ||
    col < 0 ||
    row >= state.rows ||
    col >= state.cols
  ) {
    throw new RangeError(
      `Cell (${row}, ${col}) out of bounds for ${state.rows}×${state.cols} grid`,
    );
  }
}

/** Pure reducer: returns a new snapshot, never mutates the input. */
export function applyGridEvent(state: GridSnapshot, event: GridEvent): GridSnapshot {
  switch (event.type) {
    case 'setCell': {
      assertCell(state, [event.row, event.col]);
      const cells = state.cells.map((r, i) =>
        i === event.row ? r.map((v, j) => (j === event.col ? event.value : v)) : r,
      );
      return { ...state, cells };
    }
    case 'highlightCell': {
      for (const c of event.cells) assertCell(state, c);
      const highlights = state.highlights
        .filter((h) => h.style !== event.style)
        .concat({ cells: event.cells.map((c) => [c[0], c[1]] as CellRef), style: event.style });
      return { ...state, highlights };
    }
    case 'dependency': {
      assertCell(state, event.target);
      for (const c of event.sources) assertCell(state, c);
      return state;
    }
    case 'pathCell': {
      for (const c of event.cells) assertCell(state, c);
      return { ...state, path: event.cells.map((c) => [c[0], c[1]] as CellRef) };
    }
    case 'pointer': {
      if (event.cell === null) {
        const pointers = Object.fromEntries(
          Object.entries(state.pointers).filter(([name]) => name !== event.name),
        );
        return { ...state, pointers };
      }
      assertCell(state, event.cell);
      return {
        ...state,
        pointers: { ...state.pointers, [event.name]: [event.cell[0], event.cell[1]] },
      };
    }
    case 'auxiliary':
      return {
        ...state,
        auxiliary: { ...state.auxiliary, [event.name]: { kind: event.kind, state: event.state } },
      };
    case 'note':
      return state;
    case 'clear':
      return { ...state, highlights: [], pointers: {} };
  }
}
