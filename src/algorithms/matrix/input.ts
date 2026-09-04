import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

const RANGE: [number, number] = [1, 99];

export interface MatrixInput {
  values: number[];
}

export interface RectInput {
  values: number[];
  cols: number;
}

export interface SearchInput {
  values: number[];
  cols: number;
  target: number;
}

/**
 * A square matrix given as a flat list. The side is the largest whole square that fits, so
 * dragging the size slider always leaves something usable rather than an error.
 */
export function squareSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (read row by row)',
        size: { min: 4, max: 36, default: 16 },
        range: RANGE,
      },
    ],
  };
}

export function sideOf(values: number[]): number {
  return Math.floor(Math.sqrt(values.length));
}

/** The flat list folded into rows, dropping anything past the last full square. */
export function square(values: number[]): number[][] {
  const n = sideOf(values);
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => values[r * n + c] ?? 0),
  );
}

export function generateSquareInput(seed: number, side = 4): MatrixInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  return { values: rng.shuffle(pool).slice(0, side * side) };
}

/** A rectangle: the same flat list, plus how wide each row is. */
export function rectSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (read row by row)',
        size: { min: 4, max: 36, default: 20 },
        range: RANGE,
      },
      { kind: 'int', key: 'cols', label: 'Row width', range: [2, 8], default: 5 },
    ],
  };
}

/** Rows of exactly `cols`, dropping a trailing part-row rather than padding it with nothing. */
export function rect(values: number[], cols: number): number[][] {
  const width = Math.max(1, Math.min(cols, values.length));
  const rows = Math.floor(values.length / width);
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: width }, (_, c) => values[r * width + c] ?? 0),
  );
}

export function generateRectInput(seed: number): RectInput {
  const rng = createRng(seed);
  const cols = rng.int(3, 6);
  const rows = rng.int(3, 5);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  return { values: rng.shuffle(pool).slice(0, rows * cols), cols };
}

export function searchSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (sorted into the grid)',
        size: { min: 4, max: 36, default: 20 },
        range: RANGE,
      },
      { kind: 'int', key: 'cols', label: 'Row width', range: [2, 8], default: 5 },
      { kind: 'int', key: 'target', label: 'Value to find', range: RANGE, default: 40 },
    ],
  };
}

/**
 * Whatever values are given, sorted ascending and laid out row by row. That guarantees both
 * orderings the staircase relies on, however the list was edited.
 */
export function sortedRect(values: number[], cols: number): number[][] {
  return rect(
    [...values].sort((a, b) => a - b),
    cols,
  );
}

export function generateSearchInput(seed: number): SearchInput {
  const rng = createRng(seed);
  const cols = rng.int(3, 6);
  const rows = rng.int(3, 5);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  const values = rng.shuffle(pool).slice(0, rows * cols);
  // present about two thirds of the time, so runs that find nothing also turn up
  const grid = sortedRect(values, cols);
  const present = rng.next() < 0.67;
  const at = rng.int(0, values.length - 1);
  const sorted = grid.flat();
  const target = present ? (sorted[at] ?? RANGE[0]) : pickMissing(sorted, rng);
  return { values, cols, target };
}

function pickMissing(sorted: number[], rng: ReturnType<typeof createRng>): number {
  const held = new Set(sorted);
  for (let tries = 0; tries < 40; tries++) {
    const guess = rng.int(RANGE[0], RANGE[1]);
    if (!held.has(guess)) return guess;
  }
  return RANGE[1] + 1;
}
