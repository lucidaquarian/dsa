import { describe, expect, it } from 'vitest';
import { racingSorts } from '@/algorithms/sorting';
import { generateSortInput } from '@/algorithms/sorting/input';
import { BASE_DELAY_MS } from '@/engine/playback';
import {
  cursorAt,
  decodeRaceConfig,
  encodeRaceConfig,
  RACE_SIZE,
  RaceController,
} from '@/engine/race';
import type { RaceEntry, RaceState } from '@/engine/race';
import { ArrayTracer } from '@/engine/tracer';
import { createFakeClock } from './fakeClock';

/** Lane A: compare (600 ms) then swap (900 ms) → finishes at 1500 ms. */
function laneA(): RaceEntry {
  const t = ArrayTracer.fromValues([2, 1]);
  t.compare(0, 1);
  t.swap(0, 1);
  return { id: 'a', name: 'A', trace: t.finish() };
}

/** Lane B: pointer (240 ms), set (720 ms) → finishes at 960 ms. */
function laneB(): RaceEntry {
  const t = ArrayTracer.fromValues([1, 2]);
  t.pointer('i', 0);
  t.set(1, 3);
  return { id: 'b', name: 'B', trace: t.finish() };
}

function setup(entries: RaceEntry[] = [laneA(), laneB()]) {
  const clock = createFakeClock();
  const rc = new RaceController(clock);
  rc.load(entries);
  return { clock, rc };
}

const cursors = (state: RaceState): number[] => state.lanes.map((l) => l.cursor);
const places = (state: RaceState): (number | null)[] => state.lanes.map((l) => l.place);

describe('cursorAt', () => {
  it('returns the last offset at or before the time', () => {
    const offsets = [0, 600, 1500];
    expect(cursorAt(offsets, 0)).toBe(0);
    expect(cursorAt(offsets, 599)).toBe(0);
    expect(cursorAt(offsets, 600)).toBe(1);
    expect(cursorAt(offsets, 1499)).toBe(1);
    expect(cursorAt(offsets, 1500)).toBe(2);
    expect(cursorAt(offsets, 99999)).toBe(2);
  });
});

describe('RaceController', () => {
  it('loads lanes at time zero with the slowest lane setting the duration', () => {
    const { rc } = setup();
    const state = rc.getState();
    expect(state).toMatchObject({ time: 0, duration: 1500, playing: false, speed: 1 });
    expect(state.lanes.map((l) => [l.id, l.total, l.finishTime])).toEqual([
      ['a', 2, 1500],
      ['b', 2, 960],
    ]);
    expect(cursors(state)).toEqual([0, 0]);
    expect(places(state)).toEqual([null, null]);
    expect(rc.laneSnapshot(0)?.elements.map((e) => e.value)).toEqual([2, 1]);
    expect(rc.laneEvent(0)).toBeNull();
    expect(rc.laneSnapshot(9)).toBeNull();
  });

  it('advances every lane on one clock using the playback weights', () => {
    const { clock, rc } = setup();
    rc.play();
    expect(rc.getState().playing).toBe(true);
    clock.advance(BASE_DELAY_MS * 0.4);
    expect(cursors(rc.getState())).toEqual([0, 1]);
    clock.advance(BASE_DELAY_MS - BASE_DELAY_MS * 0.4);
    expect(cursors(rc.getState())).toEqual([1, 1]);
    clock.advance(960 - 600);
    expect(cursors(rc.getState())).toEqual([1, 2]);
    expect(places(rc.getState())).toEqual([null, 1]);
    expect(rc.getState().playing).toBe(true);
    clock.advance(1500 - 960);
    const end = rc.getState();
    expect(cursors(end)).toEqual([2, 2]);
    expect(places(end)).toEqual([2, 1]);
    expect(end.playing).toBe(false);
    expect(end.time).toBe(1500);
    expect(clock.pending()).toBe(0);
    expect(rc.laneSnapshot(0)?.elements.map((e) => e.value)).toEqual([1, 2]);
    expect(rc.laneEvent(0)?.type).toBe('swap');
  });

  it('applies the speed to every lane and settles elapsed time when it changes mid-run', () => {
    const { clock, rc } = setup();
    rc.setSpeed(2);
    rc.play();
    clock.advance(480);
    expect(cursors(rc.getState())).toEqual([1, 2]);
    // Half a race-second has passed in each lane at ×2; slow down and the rest takes twice as long.
    rc.setSpeed(0.5);
    expect(rc.getState().speed).toBe(0.5);
    // Lane A has 540 race-ms left, which takes 1080 real ms at ×0.5.
    clock.advance(1079);
    expect(cursors(rc.getState())).toEqual([1, 2]);
    clock.advance(2);
    expect(cursors(rc.getState())).toEqual([2, 2]);
    rc.setSpeed(100);
    expect(rc.getState().speed).toBe(8);
    rc.setSpeed(0);
    expect(rc.getState().speed).toBe(0.25);
  });

  it('counts compares, swaps, and writes up to each cursor', () => {
    const { rc } = setup();
    rc.finish();
    const [a, b] = rc.getState().lanes;
    expect(a?.stats).toEqual({ compares: 1, swaps: 1, writes: 2 });
    expect(b?.stats).toEqual({ compares: 0, swaps: 0, writes: 1 });
    rc.seek(600);
    expect(rc.getState().lanes[0]?.stats).toEqual({ compares: 1, swaps: 0, writes: 0 });
    rc.seek(0);
    expect(rc.getState().lanes[0]?.stats).toEqual({ compares: 0, swaps: 0, writes: 0 });
  });

  it('steps through the merged boundaries of all lanes in both directions', () => {
    const { rc } = setup();
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      rc.stepForward();
      times.push(rc.getState().time);
    }
    expect(times).toEqual([240, 600, 960, 1500, 1500]);
    expect(cursors(rc.getState())).toEqual([2, 2]);
    const back: number[] = [];
    for (let i = 0; i < 5; i++) {
      rc.stepBack();
      back.push(rc.getState().time);
    }
    expect(back).toEqual([960, 600, 240, 0, 0]);
    expect(cursors(rc.getState())).toEqual([0, 0]);
  });

  it('stepping back from between boundaries always changes at least one lane', () => {
    const { rc } = setup();
    rc.seek(700);
    expect(cursors(rc.getState())).toEqual([1, 1]);
    rc.stepBack();
    expect(rc.getState().time).toBe(240);
    expect(cursors(rc.getState())).toEqual([0, 1]);
  });

  it('seek clamps, pauses at the end, and clears places when scrubbing back', () => {
    const { clock, rc } = setup();
    rc.seek(-5);
    expect(rc.getState().time).toBe(0);
    rc.play();
    rc.seek(99999);
    expect(rc.getState()).toMatchObject({ time: 1500, playing: false });
    expect(places(rc.getState())).toEqual([2, 1]);
    expect(clock.pending()).toBe(0);
    rc.seek(1000);
    expect(places(rc.getState())).toEqual([null, 1]);
    rc.restart();
    expect(rc.getState().time).toBe(0);
    expect(places(rc.getState())).toEqual([null, null]);
    rc.play();
    rc.pause();
    expect(rc.getState().playing).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  it('toggles, publishes the time every frame, and cancels frames on load and dispose', () => {
    const { clock, rc } = setup();
    rc.toggle();
    expect(rc.getState().playing).toBe(true);
    clock.advance(100);
    expect(rc.getState()).toMatchObject({ time: 100, playing: true });
    expect(cursors(rc.getState())).toEqual([0, 0]);
    rc.toggle();
    expect(rc.getState().playing).toBe(false);
    expect(clock.pending()).toBe(0);
    rc.play();
    rc.load([laneB()]);
    expect(clock.pending()).toBe(0);
    expect(rc.getState()).toMatchObject({ time: 0, playing: false });
    let calls = 0;
    rc.subscribe(() => {
      calls += 1;
    });
    rc.play();
    expect(calls).toBe(1);
    rc.dispose();
    expect(clock.pending()).toBe(0);
    rc.seek(100);
    expect(calls).toBe(1);
  });

  it('shows zero-duration events at the same time as the event before them, from load onwards', () => {
    const base = laneA().trace;
    const events = base.events.map((e, i) => (i === 0 ? { ...e, duration: 0 } : e));
    const { rc } = setup([{ id: 'z', name: 'Z', trace: { ...base, events } }]);
    // The compare costs nothing, so the initial state already shows it.
    expect(cursors(rc.getState())).toEqual([1]);
    expect(rc.getState().duration).toBe(900);
    rc.stepForward();
    expect(rc.getState().time).toBe(900);
    expect(cursors(rc.getState())).toEqual([2]);
    rc.stepBack();
    expect(rc.getState().time).toBe(0);
    expect(cursors(rc.getState())).toEqual([1]);
    rc.seek(0);
    expect(cursors(rc.getState())).toEqual([1]);
  });

  it('play is a no-op at the end and with no lanes', () => {
    const { clock, rc } = setup();
    rc.finish();
    rc.play();
    expect(rc.getState().playing).toBe(false);
    expect(clock.pending()).toBe(0);
    const empty = new RaceController(createFakeClock());
    empty.play();
    empty.seek(10);
    empty.stepForward();
    expect(empty.getState()).toMatchObject({ playing: false, time: 0, lanes: [] });
  });

  it('keeps unchanged lane objects between publishes and only notifies on change', () => {
    const { rc } = setup();
    const before = rc.getState().lanes[0];
    let notified = 0;
    rc.subscribe(() => {
      notified += 1;
    });
    rc.seek(240);
    expect(rc.getState().lanes[0]).toBe(before);
    expect(rc.getState().lanes[1]).not.toBe(before);
    expect(notified).toBe(1);
    rc.seek(240);
    expect(notified).toBe(1);
  });

  it('breaks finish-time ties by lane order and reloading keeps the speed', () => {
    const { rc } = setup([laneA(), laneA(), laneB()]);
    rc.setSpeed(4);
    rc.finish();
    expect(places(rc.getState())).toEqual([2, 3, 1]);
    rc.play();
    rc.load([laneB()]);
    expect(rc.getState()).toMatchObject({ time: 0, duration: 960, playing: false, speed: 4 });
    expect(rc.getState().lanes).toHaveLength(1);
  });

  it('races the real sorting algorithms on one input to a sorted finish', () => {
    const input = generateSortInput(7, 12);
    const entries = racingSorts.map((a) => ({ id: a.id, name: a.name, trace: a.run(input) }));
    const { rc } = setup(entries);
    rc.finish();
    const state = rc.getState();
    const sorted = [...input.values].sort((x, y) => x - y);
    state.lanes.forEach((lane, i) => {
      expect(lane.place).not.toBeNull();
      expect(lane.cursor).toBe(lane.total);
      expect(rc.laneSnapshot(i)?.elements.map((e) => e.value)).toEqual(sorted);
      // counting sort compares nothing at all — that is the point of it — so the claim is
      // that every lane did some work, not that every lane compared something
      expect(lane.stats.compares + lane.stats.swaps + lane.stats.writes).toBeGreaterThan(0);
      expect(lane.stats.writes).toBeGreaterThan(0);
    });
    // every lane finishes in a place of its own, numbered from 1 — derived from the registry
    // rather than written out, so adding a sort does not need this line edited
    expect([...places(state)].map(Number).sort((a, b) => a - b)).toEqual(
      racingSorts.map((_, i) => i + 1),
    );
    // The same seed reproduces the same finishing order.
    const again = new RaceController(createFakeClock());
    again.load(entries);
    again.finish();
    expect(places(again.getState())).toEqual(places(state));
  });
});

describe('race config codec', () => {
  const known = ['bubble-sort', 'insertion-sort', 'quick-sort'];

  it('falls back to defaults for missing or malformed values', () => {
    expect(decodeRaceConfig('', known)).toEqual({
      seed: null,
      size: RACE_SIZE.default,
      algorithms: known,
    });
    expect(decodeRaceConfig('seed=0&size=abc&algos=nope', known)).toEqual({
      seed: null,
      size: RACE_SIZE.default,
      algorithms: known,
    });
    expect(decodeRaceConfig('seed=-3&size=999', known).seed).toBeNull();
    // randomSeed() can return any unsigned 32-bit value, so ten-digit seeds must be accepted.
    expect(decodeRaceConfig('seed=1234567890', known).seed).toBe(1234567890);
    expect(decodeRaceConfig('seed=4294967295', known).seed).toBe(4294967295);
    expect(decodeRaceConfig('seed=4294967296', known).seed).toBeNull();
    expect(decodeRaceConfig('size=999', known).size).toBe(RACE_SIZE.max);
    expect(decodeRaceConfig('size=1', known).size).toBe(RACE_SIZE.min);
  });

  it('keeps known algorithms in display order and drops duplicates', () => {
    const config = decodeRaceConfig(
      'seed=42&size=8&algos=quick-sort,bubble-sort,quick-sort,x',
      known,
    );
    expect(config).toEqual({ seed: 42, size: 8, algorithms: ['bubble-sort', 'quick-sort'] });
  });

  it('round-trips and leaves defaults out of the query', () => {
    const config = { seed: 42, size: 8, algorithms: ['quick-sort', 'bubble-sort'] };
    const query = encodeRaceConfig(config, known);
    expect(query).toBe('seed=42&size=8&algos=bubble-sort%2Cquick-sort');
    expect(decodeRaceConfig(query, known)).toEqual({
      ...config,
      algorithms: ['bubble-sort', 'quick-sort'],
    });
    expect(
      encodeRaceConfig({ seed: null, size: RACE_SIZE.default, algorithms: known }, known),
    ).toBe('');
    expect(encodeRaceConfig({ seed: 1, size: RACE_SIZE.default, algorithms: [] }, known)).toBe(
      'seed=1',
    );
  });
});
