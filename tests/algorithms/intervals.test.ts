import { describe, expect, it } from 'vitest';
import { gasStation } from '@/algorithms/intervals/gasStation';
import { jumpGame } from '@/algorithms/intervals/jumpGame';
import { intervalMerging } from '@/algorithms/intervals/merge';
import { meetingRooms } from '@/algorithms/intervals/meetingRooms';
import { DAY, intervals, type Interval } from '@/algorithms/intervals/input';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'array' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const state = (value: unknown): Record<string, unknown> => (value ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/** Which units of time any booking covers — the definition both interval pages work from. */
function coverage(list: readonly Interval[]): number[] {
  return Array.from(
    { length: DAY },
    (_, time) => list.filter((item) => item.start <= time && time < item.end).length,
  );
}

describe('Merging intervals', () => {
  it('produces the blocks that marking every covered minute produces', () => {
    for (const seed of SEEDS) {
      const input = intervalMerging.generateInput(seed);
      const covered = coverage(intervals(input));
      const expected: string[] = [];
      let from = -1;
      for (let time = 0; time <= DAY; time++) {
        const busy = (covered[time] ?? 0) > 0;
        if (busy && from === -1) from = time;
        if (!busy && from !== -1) {
          expected.push(`${String(from)}–${String(time)}`);
          from = -1;
        }
      }
      const reported = state(lastOf(intervalMerging.run(input)).auxiliary.result?.state);
      expect(String(reported.spans).split(' '), `seed ${String(seed)}`).toEqual(expected);
      expect(Number(reported.blocks)).toBe(expected.length);
      expect(Number(reported['time in use'])).toBe(covered.filter((n) => n > 0).length);
    }
  });

  it('draws the merged row over exactly the busy minutes', () => {
    for (const seed of SEEDS) {
      const input = intervalMerging.generateInput(seed);
      const list = intervals(input);
      const snapshot = lastOf(intervalMerging.run(input));
      const row = snapshot.cells[list.length] ?? [];
      const covered = coverage(list);
      for (let time = 0; time < DAY; time++)
        expect(row[time] === null, `seed ${String(seed)} at ${String(time)}`).toBe(
          (covered[time] ?? 0) === 0,
        );
    }
  });

  it('generates bookings that both overlap and leave a gap', () => {
    // All-overlapping bookings merge into one block and never show where a merge stops;
    // non-overlapping ones never show a merge at all.
    for (const seed of SEEDS) {
      const reported = state(
        lastOf(intervalMerging.run(intervalMerging.generateInput(seed))).auxiliary.result?.state,
      );
      expect(Number(reported.blocks), `seed ${String(seed)}`).toBeGreaterThan(1);
      expect(Number(reported.blocks)).toBeLessThan(Number(reported.bookings));
    }
  });

  it('joins bookings that touch without overlapping', () => {
    // 1–4 and 4–7 share no minute, but leave no gap either, so the room is busy 1–7. The
    // generated bookings rarely land exactly end-to-end, so the rule is pinned by hand.
    const reported = state(
      lastOf(intervalMerging.run({ starts: [1, 4], ends: [4, 7] })).auxiliary.result?.state,
    );
    expect(reported.spans).toBe('1–7');
    expect(Number(reported.blocks)).toBe(1);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = intervalMerging.generateInput(seed);
      const a = intervalMerging.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(intervalMerging.run(input).events));
      expectValidLineReferences(intervalMerging, a);
    }
  });
});

describe('Minimum meeting rooms', () => {
  it('reports the busiest instant, counted directly', () => {
    for (const seed of SEEDS) {
      const input = meetingRooms.generateInput(seed);
      const covered = coverage(intervals(input));
      const reported = state(lastOf(meetingRooms.run(input)).auxiliary.result?.state);
      expect(Number(reported['rooms needed']), `seed ${String(seed)}`).toBe(Math.max(...covered));
      expect(covered[Number(reported['busiest time'])]).toBe(Number(reported['rooms needed']));
    }
  });

  it('names bookings that really do run at the busiest instant', () => {
    for (const seed of SEEDS) {
      const input = meetingRooms.generateInput(seed);
      const list = intervals(input);
      const reported = state(lastOf(meetingRooms.run(input)).auxiliary.result?.state);
      const at = Number(reported['busiest time']);
      const named = String(reported['at once']).split(' ');
      expect(named.length).toBe(Number(reported['rooms needed']));
      for (const id of named) {
        const item = list.find((candidate) => candidate.id === id);
        expect(item, `${id} is not a booking`).toBeDefined();
        expect(item ? item.start <= at && at < item.end : false).toBe(true);
      }
    }
  });

  it('draws a running count that matches the coverage at every minute', () => {
    for (const seed of SEEDS) {
      const input = meetingRooms.generateInput(seed);
      const list = intervals(input);
      const covered = coverage(list);
      const row = lastOf(meetingRooms.run(input)).cells[list.length] ?? [];
      for (let time = 0; time < DAY; time++)
        expect(Number(row[time] ?? 0), `seed ${String(seed)} at ${String(time)}`).toBe(
          covered[time] ?? 0,
        );
    }
  });

  it('lets a room be reused the instant it is freed', () => {
    // Half-open bookings: 1–4 and 4–7 need one room, not two.
    const reported = state(
      lastOf(meetingRooms.run({ starts: [1, 4], ends: [4, 7] })).auxiliary.result?.state,
    );
    expect(Number(reported['rooms needed'])).toBe(1);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = meetingRooms.generateInput(seed);
      const a = meetingRooms.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(meetingRooms.run(input).events));
      expectValidLineReferences(meetingRooms, a);
    }
  });
});

describe('Gas station circuit', () => {
  it('agrees with trying every station, and names one that works', () => {
    for (const seed of SEEDS) {
      const input = gasStation.generateInput(seed);
      // Every start, checked the slow way.
      const works: number[] = [];
      for (let from = 0; from < input.gas.length; from++) {
        let tank = 0;
        let ok = true;
        for (let step = 0; step < input.gas.length; step++) {
          const at = (from + step) % input.gas.length;
          tank += (input.gas[at] ?? 0) - (input.cost[at] ?? 0);
          if (tank < 0) {
            ok = false;
            break;
          }
        }
        if (ok) works.push(from);
      }
      const reported = state(lastOf(gasStation.run(input)).auxiliary.result?.state);
      expect(reported['can finish'], `seed ${String(seed)}`).toBe(works.length > 0);
      if (works.length > 0) expect(works).toContain(Number(reported['start at']));
    }
  });

  it('restarts at least once on every generated circuit', () => {
    // If station 0 works, the reset that makes the one-pass version correct never happens.
    for (const seed of SEEDS) {
      const reported = state(
        lastOf(gasStation.run(gasStation.generateInput(seed))).auxiliary.result?.state,
      );
      expect(Number(reported.resets), `seed ${String(seed)}`).toBeGreaterThan(0);
    }
  });

  it('reaches both outcomes across its seeds', () => {
    const outcomes = SEEDS.map(
      (seed) =>
        state(lastOf(gasStation.run(gasStation.generateInput(seed))).auxiliary.result?.state)[
          'can finish'
        ],
    );
    expect(new Set(outcomes)).toEqual(new Set([true, false]));
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = gasStation.generateInput(seed);
      const a = gasStation.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(gasStation.run(input).events));
      expectValidLineReferences(gasStation, a);
    }
  });
});

describe('Jump game', () => {
  it('agrees with a breadth-first search over the squares', () => {
    for (const seed of SEEDS) {
      const input = jumpGame.generateInput(seed);
      const jumps = input.jumps;
      const seen = new Set([0]);
      const queue = [0];
      let arrived = false;
      while (queue.length > 0) {
        const at = queue.shift() ?? 0;
        if (at >= jumps.length - 1) {
          arrived = true;
          break;
        }
        for (let step = 1; step <= (jumps[at] ?? 0); step++) {
          const next = at + step;
          if (next < jumps.length && !seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      const reported = state(lastOf(jumpGame.run(input)).auxiliary.result?.state);
      expect(reported['can finish'], `seed ${String(seed)}: ${jumps.join(',')}`).toBe(arrived);
    }
  });

  it('gets stuck only where nothing really reaches', () => {
    for (const seed of SEEDS) {
      const input = jumpGame.generateInput(seed);
      const reported = state(lastOf(jumpGame.run(input)).auxiliary.result?.state);
      if (reported['can finish'] !== false) continue;
      const stuck = Number(reported['stuck at']);
      for (let i = 0; i < stuck; i++)
        expect(i + (input.jumps[i] ?? 0), `seed ${String(seed)} from ${String(i)}`).toBeLessThan(
          stuck,
        );
    }
  });

  it('has a square to stall on, and reaches both outcomes', () => {
    const outcomes = SEEDS.map((seed) => {
      const input = jumpGame.generateInput(seed);
      expect(input.jumps.slice(1, -1), `seed ${String(seed)}`).toContain(0);
      return state(lastOf(jumpGame.run(input)).auxiliary.result?.state)['can finish'];
    });
    expect(new Set(outcomes)).toEqual(new Set([true, false]));
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = jumpGame.generateInput(seed);
      const a = jumpGame.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(jumpGame.run(input).events));
      expectValidLineReferences(jumpGame, a);
    }
  });
});
