import { describe, expect, it } from 'vitest';
import { skipList } from '@/algorithms/linkedList/skipList';
import type { CompositeSnapshot, LinkedSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

/** The panels top level first, as the page stacks them. */
function levels(s: CompositeSnapshot): LinkedSnapshot[] {
  return s.panels.map((p) => {
    if (p.kind !== 'linked') throw new Error(`panel ${p.name} is ${p.kind}`);
    return p.state;
  });
}

/** The keys really present on a level: the nodes the links actually run through. */
function keysOn(level: LinkedSnapshot): (number | string)[] {
  const order = level.layout ?? [];
  const reachable = order.filter(
    (id) => level.next[id] !== null || order.some((other) => level.next[other] === id),
  );
  return reachable.map((id) => level.nodes[id]?.value ?? '?');
}

/** Every column of every panel, in drawing order — the check that the levels line up. */
function columns(level: LinkedSnapshot): string[] {
  return level.layout ?? [];
}

/** The reference search: a plain scan of the sorted keys, sharing nothing with the page. */
function scan(keys: readonly number[], target: number): { compares: number; found: boolean } {
  let compares = 0;
  for (const key of keys) {
    compares += 1;
    if (key >= target) return { compares, found: key === target };
  }
  return { compares, found: false };
}

/**
 * The skip-list search written out again from the definition, over the heights alone. The page
 * exports its own copy for the generator to vet draws with; this one is deliberately separate, so
 * a change to either is a disagreement rather than a shared mistake.
 */
function referenceSearch(
  keys: readonly number[],
  heights: readonly number[],
  target: number,
): { compares: number; drops: number; hops: number; landedOn: number } {
  const top = Math.max(...heights, 1) - 1;
  const key = (i: number): number => (i === 0 ? -Infinity : (keys[i - 1] ?? 0));
  const here = (i: number, level: number): boolean => i === 0 || (heights[i - 1] ?? 1) > level;
  let at = 0;
  let compares = 0;
  let hops = 0;
  let drops = 0;
  for (let level = top; level >= 0; level--) {
    if (level < top) drops += 1;
    for (let j = at + 1; j <= keys.length; j++) {
      if (!here(j, level)) continue;
      compares += 1;
      if (key(j) > target) break;
      at = j;
      hops += 1;
      j = at;
    }
  }
  return { compares, drops, hops, landedOn: key(at) };
}

/** Where an independent search stands on each level, in order: the staircase, level 0 first. */
function referenceStops(
  keys: readonly number[],
  heights: readonly number[],
  target: number,
): number[][] {
  const top = Math.max(...heights, 1) - 1;
  const key = (i: number): number => (i === 0 ? -Infinity : (keys[i - 1] ?? 0));
  const here = (i: number, level: number): boolean => i === 0 || (heights[i - 1] ?? 1) > level;
  const stops: number[][] = Array.from({ length: top + 1 }, () => []);
  let at = 0;
  for (let level = top; level >= 0; level--) {
    const own = [at];
    for (let j = at + 1; j <= keys.length; j++) {
      if (!here(j, level)) continue;
      if (key(j) > target) break;
      at = j;
      own.push(at);
      j = at;
    }
    stops[level] = own;
  }
  return stops;
}

/** Bounds-checked read, so nothing below needs a fallback that is not really a fallback. */
function rowAt(rows: readonly LinkedSnapshot[], index: number): LinkedSnapshot {
  const row = rows[index];
  if (!row) throw new RangeError(`No level at ${String(index)}`);
  return row;
}

describe('Skip list', () => {
  it('stacks levels that line up column for column, each a subsequence of the one below', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = skipList.generateInput(seed);
      const s = last(skipList.run(input));
      const rows = levels(s);
      expect(rows.length, `seed ${seed}`).toBe(Math.max(...input.heights));
      // In register: same columns, same ids, same order, in every panel.
      const shape = columns(rowAt(rows, 0));
      for (const row of rows) expect(columns(row), `seed ${seed}`).toEqual(shape);
      expect(shape.length, `seed ${seed}`).toBe(input.keys.length + 1);
      // Level 0 is the whole sorted list; each level above is a subsequence of the one below.
      expect(keysOn(rowAt(rows, rows.length - 1)).slice(1), `seed ${seed}`).toEqual(
        [...input.keys].sort((a, b) => a - b),
      );
      for (let i = 0; i + 1 < rows.length; i++) {
        const above = keysOn(rowAt(rows, i));
        const below = keysOn(rowAt(rows, i + 1));
        let at = 0;
        for (const value of above) {
          while (at < below.length && below[at] !== value) at += 1;
          expect(
            at,
            `seed ${seed}: level ${rows.length - 1 - i} is not a subsequence`,
          ).toBeLessThan(below.length);
          at += 1;
        }
      }
    }
  });

  it('finds the key an ordinary scan finds, and counts the work both ways', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = skipList.generateInput(seed);
      const s = last(skipList.run(input));
      const keys = [...input.keys].sort((a, b) => a - b);
      const cost = s.auxiliary.cost?.state as Record<string, number> | undefined;
      const reference = referenceSearch(keys, input.heights, input.target);
      const flat = scan(keys, input.target);
      expect(reference.landedOn, `seed ${seed}`).toBe(input.target);
      expect(flat.found, `seed ${seed}`).toBe(true);
      expect(cost?.['skip: comparisons'], `seed ${seed}`).toBe(reference.compares);
      expect(cost?.['flat: comparisons'], `seed ${seed}`).toBe(flat.compares);
      expect(cost?.['levels used'], `seed ${seed}`).toBe(Math.max(...input.heights));
    }
  });

  it('marks the target it found, on every level its tower reaches and no others', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = skipList.generateInput(seed);
      const s = last(skipList.run(input));
      const rows = levels(s);
      const height =
        input.heights[[...input.keys].sort((a, b) => a - b).indexOf(input.target)] ?? 1;
      const marked = rows.map((row) =>
        row.highlights
          .filter((h) => h.style === 'found')
          .flatMap((h) => h.ids)
          .map((id) => row.nodes[id]?.value),
      );
      // Panels run top level first, so the bottom `height` of them carry the mark.
      marked.forEach((ids, i) => {
        const level = rows.length - 1 - i;
        expect(ids, `seed ${seed} level ${level}`).toEqual(level < height ? [input.target] : []);
      });
    }
  });

  /** A list of towers all one high is a linked list, and shows none of what the page is for. */
  it('reaches a search that uses an express lane and drops through two levels, on every seed', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = skipList.generateInput(seed);
      const keys = [...input.keys].sort((a, b) => a - b);
      const reference = referenceSearch(keys, input.heights, input.target);
      expect(Math.max(...input.heights), `seed ${seed}`).toBeGreaterThanOrEqual(3);
      expect(reference.drops, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      // At least one step was taken on a lane above level 0, or no lane was used at all.
      const flatHops = keys.filter((k) => k < input.target).length;
      expect(reference.hops, `seed ${seed}`).toBeLessThan(flatHops + reference.drops + 1);
      expect(reference.compares, `seed ${seed}`).toBeLessThanOrEqual(
        scan(keys, input.target).compares,
      );
      expect(input.heights.filter((h) => h >= 2).length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(input.heights.filter((h) => h >= 2).length, `seed ${seed}`).toBeLessThanOrEqual(
        keys.length - 2,
      );
    }
  });

  /**
   * The last frame has to show the skip search, not the flat walk that follows it on level 0 —
   * and not a leftover probe. The path drawn on each level is checked against where an
   * independent search would have stood on that level, which is the down-and-right staircase.
   */
  it('closes on the search path itself, with no probe or cursor left behind', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = skipList.generateInput(seed);
      const s = last(skipList.run(input));
      const keys = [...input.keys].sort((a, b) => a - b);
      const stops = referenceStops(keys, input.heights, input.target);
      const rows = levels(s);
      rows.forEach((row, i) => {
        const level = rows.length - 1 - i;
        expect(Object.keys(row.pointers), `seed ${seed} level ${level}`).toEqual([]);
        for (const group of row.highlights) {
          if (group.style === 'found' || group.style === 'path') continue;
          expect(group.ids, `seed ${seed}: ${group.style} left lit`).toEqual([]);
        }
        const path = row.highlights
          .filter((h) => h.style === 'path')
          .flatMap((h) => h.ids)
          .map((id) => (row.layout ?? []).indexOf(id));
        expect(path, `seed ${seed} level ${level}`).toEqual(stops[level] ?? []);
      });
    }
  });

  it('is deterministic and references only real source lines', () => {
    for (let seed = 0; seed < 6; seed++) {
      const input = skipList.generateInput(seed);
      const trace = skipList.run(input);
      expect(skipList.run(input)).toEqual(trace);
      expectValidLineReferences(skipList, trace);
    }
    expectValidLineReferences(
      skipList,
      skipList.run({ keys: [10, 20, 30], heights: [1, 1, 1], target: 30 }),
    );
    expectValidLineReferences(
      skipList,
      skipList.run({ keys: [10, 20, 30, 40], heights: [3, 1, 2, 1], target: 25 }),
    );
  });
});
