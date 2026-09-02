import { describe, expect, it } from 'vitest';
import { applyGridEvent, createGridSnapshot, gridFromCells } from '@/engine/reducers/grid';
import { deepFreeze } from '@/engine/snapshot';
import { GridTracer } from '@/engine/tracer';

const base = () => deepFreeze(createGridSnapshot(2, 3, { fill: 0, rowLabels: ['a', 'b'] }));

describe('applyGridEvent', () => {
  it('creates a filled grid with labels', () => {
    const s = base();
    expect(s.cells).toEqual([
      [0, 0, 0],
      [0, 0, 0],
    ]);
    expect(s.rowLabels).toEqual(['a', 'b']);
    expect(s.colLabels).toBeNull();
  });

  it('gridFromCells copies rows and rejects ragged input', () => {
    const cells = [
      [1, 2],
      [3, 4],
    ];
    const s = gridFromCells(cells);
    expect(s.rows).toBe(2);
    expect(s.cols).toBe(2);
    expect(s.cells).not.toBe(cells);
    expect(() => gridFromCells([[1], [2, 3]])).toThrow(RangeError);
  });

  it('setCell replaces one value and validates bounds', () => {
    const s = applyGridEvent(base(), { type: 'setCell', row: 1, col: 2, value: 'x' });
    expect(s.cells[1]?.[2]).toBe('x');
    expect(s.cells[0]).toEqual([0, 0, 0]);
    expect(() => applyGridEvent(s, { type: 'setCell', row: 2, col: 0, value: 1 })).toThrow(
      RangeError,
    );
    expect(() => applyGridEvent(s, { type: 'setCell', row: 0, col: 3, value: 1 })).toThrow(
      RangeError,
    );
  });

  it('highlightCell replaces same-style highlights only', () => {
    let s = applyGridEvent(base(), { type: 'highlightCell', cells: [[0, 0]], style: 'active' });
    s = applyGridEvent(s, { type: 'highlightCell', cells: [[1, 1]], style: 'visited' });
    s = applyGridEvent(s, { type: 'highlightCell', cells: [[0, 1]], style: 'active' });
    expect(s.highlights).toEqual([
      { cells: [[1, 1]], style: 'visited' },
      { cells: [[0, 1]], style: 'active' },
    ]);
  });

  it('dependency validates cells but leaves state unchanged', () => {
    const s = base();
    expect(
      applyGridEvent(s, {
        type: 'dependency',
        target: [1, 1],
        sources: [
          [0, 1],
          [1, 0],
        ],
      }),
    ).toBe(s);
    expect(() => applyGridEvent(s, { type: 'dependency', target: [5, 5], sources: [] })).toThrow(
      RangeError,
    );
  });

  it('pathCell stores an ordered path; pointer sets and clears', () => {
    let s = applyGridEvent(base(), {
      type: 'pathCell',
      cells: [
        [0, 0],
        [1, 1],
      ],
    });
    expect(s.path).toEqual([
      [0, 0],
      [1, 1],
    ]);
    s = applyGridEvent(s, { type: 'pointer', name: 'k', cell: [1, 2] });
    expect(s.pointers).toEqual({ k: [1, 2] });
    s = applyGridEvent(s, { type: 'pointer', name: 'k', cell: null });
    expect(s.pointers).toEqual({});
  });

  it('clear removes highlights and pointers but keeps path and values', () => {
    let s = applyGridEvent(base(), { type: 'setCell', row: 0, col: 0, value: 7 });
    s = applyGridEvent(s, { type: 'pathCell', cells: [[0, 0]] });
    s = applyGridEvent(s, { type: 'pointer', name: 'p', cell: [0, 0] });
    s = applyGridEvent(s, { type: 'highlightCell', cells: [[0, 0]], style: 'active' });
    s = applyGridEvent(s, { type: 'clear' });
    expect(s.cells[0]?.[0]).toBe(7);
    expect(s.path).toEqual([[0, 0]]);
    expect(s.pointers).toEqual({});
    expect(s.highlights).toEqual([]);
  });

  it('never mutates a frozen input', () => {
    const s = base();
    applyGridEvent(s, { type: 'setCell', row: 0, col: 0, value: 1 });
    applyGridEvent(s, { type: 'highlightCell', cells: [[0, 0]], style: 'path' });
    applyGridEvent(s, { type: 'pathCell', cells: [[0, 0]] });
    expect(s).toEqual(createGridSnapshot(2, 3, { fill: 0, rowLabels: ['a', 'b'] }));
  });
});

describe('GridTracer', () => {
  it('records events with snapshots and reads cells', () => {
    const t = GridTracer.empty(2, 2, { fill: 0 });
    t.line(1).say('fill').setCell(0, 1, 5);
    t.dependency([1, 1], [[0, 1]]);
    expect(t.cell(0, 1)).toBe(5);
    expect(() => t.cell(3, 3)).toThrow(RangeError);
    const trace = t.finish();
    expect(trace.structure).toBe('grid');
    expect(trace.events).toHaveLength(2);
    expect(trace.snapshots[1]?.cells[0]?.[1]).toBe(5);
    expect(Object.isFrozen(trace.snapshots[0]?.cells)).toBe(true);
  });
});
