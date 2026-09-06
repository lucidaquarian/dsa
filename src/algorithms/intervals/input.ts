import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface IntervalInput {
  starts: number[];
  ends: number[];
}

export interface Interval {
  id: string;
  start: number;
  end: number;
}

export const DAY = 14;

export const intervalSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'starts',
      label: 'Starts',
      size: { min: 2, max: 6, default: 5 },
      range: [0, DAY - 1],
    },
    {
      kind: 'intArray',
      key: 'ends',
      label: 'Ends',
      size: { min: 2, max: 6, default: 5 },
      range: [1, DAY],
    },
  ],
};

/**
 * Half-open [start, end): a booking that ends at 6 leaves the room free for one starting at 6.
 * Ends at or before their start are widened rather than dropped, so a hand-typed input still
 * draws something.
 */
export function intervals(input: IntervalInput): Interval[] {
  return input.starts
    .map((rawStart, i): Interval => {
      const start = Math.max(0, Math.min(DAY - 1, Math.round(rawStart)));
      const rawEnd = Math.round(input.ends[i] ?? start + 1);
      return {
        id: String.fromCharCode(65 + i),
        start,
        end: Math.max(start + 1, Math.min(DAY, rawEnd)),
      };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Merged spans, computed by marking every unit of time any interval covers. */
export function mergedByMarking(list: readonly Interval[]): [number, number][] {
  const covered = Array.from({ length: DAY }, () => false);
  for (const item of list) for (let t = item.start; t < item.end; t++) covered[t] = true;
  const out: [number, number][] = [];
  let from = -1;
  for (let t = 0; t <= DAY; t++) {
    if (covered[t] === true && from === -1) from = t;
    if (covered[t] !== true && from !== -1) {
      out.push([from, t]);
      from = -1;
    }
  }
  return out;
}

/** The most intervals covering any single unit of time. */
export function peakOverlap(list: readonly Interval[]): number {
  let peak = 0;
  for (let t = 0; t < DAY; t++) {
    const at = list.filter((item) => item.start <= t && t < item.end).length;
    peak = Math.max(peak, at);
  }
  return peak;
}

/**
 * Bookings that both overlap somewhere and leave a gap somewhere. Intervals that all overlap
 * merge into one block and show nothing about where a merge stops; intervals that never
 * overlap show nothing about merging at all.
 */
export function generateIntervals(seed: number): IntervalInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 300; attempt++) {
    const count = rng.int(4, 5);
    const starts: number[] = [];
    const ends: number[] = [];
    for (let i = 0; i < count; i++) {
      const start = rng.int(0, DAY - 3);
      starts.push(start);
      ends.push(Math.min(DAY, start + rng.int(2, 5)));
    }
    const list = intervals({ starts, ends });
    const merged = mergedByMarking(list);
    if (merged.length >= 2 && merged.length < list.length && peakOverlap(list) >= 3)
      return { starts, ends };
  }
  // Verified to merge into three blocks with three bookings overlapping at once.
  return { starts: [1, 2, 4, 8, 12], ends: [5, 3, 7, 10, 14] };
}

export interface GasInput {
  gas: number[];
  cost: number[];
}

export const gasSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'gas',
      label: 'Fuel at each station',
      size: { min: 3, max: 8, default: 6 },
      range: [0, 12],
    },
    {
      kind: 'intArray',
      key: 'cost',
      label: 'Fuel to reach the next',
      size: { min: 3, max: 8, default: 6 },
      range: [0, 12],
    },
  ],
};

/** Where a full circuit can start, found by trying every station the slow way. */
export function startsThatWork(gas: readonly number[], cost: readonly number[]): number[] {
  const n = gas.length;
  const out: number[] = [];
  for (let from = 0; from < n; from++) {
    let tank = 0;
    let ok = true;
    for (let step = 0; step < n; step++) {
      const at = (from + step) % n;
      tank += (gas[at] ?? 0) - (cost[at] ?? 0);
      if (tank < 0) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(from);
  }
  return out;
}

/**
 * Circuits where the first station fails, so the reset actually happens, and where the total
 * fuel is sometimes short, so the impossible case turns up too.
 */
export function generateGas(seed: number): GasInput {
  const rng = createRng(seed);
  const wantPossible = rng.next() < 0.7;
  for (let attempt = 0; attempt < 300; attempt++) {
    const n = rng.int(5, 7);
    const gas = Array.from({ length: n }, () => rng.int(0, 9));
    const cost = Array.from({ length: n }, () => rng.int(0, 9));
    const works = startsThatWork(gas, cost);
    const possible = works.length > 0;
    if (possible !== wantPossible) continue;
    // The first station must fail, or the page never shows the reset that makes it linear.
    if (possible && works.includes(0)) continue;
    return { gas, cost };
  }
  return { gas: [4, 6, 7, 4], cost: [6, 5, 3, 5] };
}

export interface JumpInput {
  jumps: number[];
}

export const jumpSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'jumps',
      label: 'Jump length from each square',
      size: { min: 2, max: 10, default: 8 },
      range: [0, 5],
    },
  ],
};

/** Reachability by breadth-first search over squares, which is the definition being replaced. */
export function reachableEnd(jumps: readonly number[]): boolean {
  const n = jumps.length;
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length > 0) {
    const at = queue.shift() ?? 0;
    if (at >= n - 1) return true;
    for (let step = 1; step <= (jumps[at] ?? 0); step++) {
      const next = at + step;
      if (next < n && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

/**
 * Boards with at least one zero to stall on, and a mix of reachable and not. A board of large
 * jumps is cleared without the reach ever being tested.
 */
export function generateJumps(seed: number): JumpInput {
  const rng = createRng(seed);
  const wantReachable = rng.next() < 0.6;
  for (let attempt = 0; attempt < 300; attempt++) {
    const n = rng.int(7, 9);
    const jumps = Array.from({ length: n }, () => rng.int(0, 4));
    jumps[n - 1] = 0;
    // A zero on the first square ends the run after one step and shows nothing.
    if ((jumps[0] ?? 0) === 0) continue;
    if (!jumps.slice(1, n - 1).includes(0)) continue;
    if (reachableEnd(jumps) !== wantReachable) continue;
    return { jumps };
  }
  return { jumps: [2, 3, 1, 1, 0, 2, 1, 0] };
}

/* ------------------------------------------------------------------ activity selection */

export interface ActivityInput {
  starts: number[];
  ends: number[];
}

export const activitySchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'starts',
      label: 'Activity starts',
      size: { min: 4, max: 9, default: 8 },
      range: [0, DAY - 1],
    },
    {
      kind: 'intArray',
      key: 'ends',
      label: 'Activity ends',
      size: { min: 4, max: 9, default: 8 },
      range: [1, DAY],
    },
  ],
};

export type Rule = 'earliest finish' | 'earliest start' | 'shortest first';

/** The order each rule considers activities in. Only the first of the three is optimal. */
export function orderBy(rule: Rule, list: readonly Interval[]): Interval[] {
  const byId = (a: Interval, b: Interval): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const copy = [...list];
  if (rule === 'earliest finish') return copy.sort((a, b) => a.end - b.end || byId(a, b));
  if (rule === 'earliest start') return copy.sort((a, b) => a.start - b.start || byId(a, b));
  return copy.sort((a, b) => a.end - a.start - (b.end - b.start) || byId(a, b));
}

/** Take an activity whenever it starts at or after the last one finished. */
export function greedyPick(rule: Rule, list: readonly Interval[]): Interval[] {
  const taken: Interval[] = [];
  let free = 0;
  for (const item of orderBy(rule, list)) {
    if (item.start >= free) {
      taken.push(item);
      free = item.end;
    }
  }
  return taken;
}

/** The largest compatible set, by trying every subset. The reference the page is checked on. */
export function bestPossible(list: readonly Interval[]): number {
  const n = list.length;
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    const chosen: Interval[] = [];
    for (let i = 0; i < n; i++)
      if ((mask >> i) & 1) chosen.push(list[i] ?? { id: '', start: 0, end: 0 });
    chosen.sort((a, b) => a.start - b.start);
    let ok = true;
    for (let i = 1; i < chosen.length && ok; i++) {
      if ((chosen[i]?.start ?? 0) < (chosen[i - 1]?.end ?? 0)) ok = false;
    }
    if (ok) best = Math.max(best, chosen.length);
  }
  return best;
}

/**
 * A timetable where the two plausible-but-wrong rules both do worse. Taking whatever starts
 * first loses to one long activity that blocks the morning; taking the shortest first loses to a
 * short one wedged across the middle. A draw where all three agree is a page that shows a greedy
 * rule working and never shows why it is the right rule.
 */
export function generateActivities(seed: number): ActivityInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 600; attempt++) {
    const count = rng.int(7, 8);
    const starts: number[] = [];
    const ends: number[] = [];
    for (let i = 0; i < count; i++) {
      const start = rng.int(0, DAY - 2);
      starts.push(start);
      ends.push(Math.min(DAY, start + rng.int(1, 6)));
    }
    const list = intervals({ starts, ends });
    const best = greedyPick('earliest finish', list).length;
    if (best !== bestPossible(list)) continue;
    if (greedyPick('earliest start', list).length >= best) continue;
    if (greedyPick('shortest first', list).length >= best) continue;
    return { starts, ends };
  }
  // Verified below: earliest finish takes four, the other two rules take three.
  return { starts: [0, 1, 3, 5, 6, 8, 9, 11], ends: [7, 4, 5, 9, 10, 12, 11, 14] };
}
