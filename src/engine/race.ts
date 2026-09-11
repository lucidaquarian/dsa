import { BASE_DELAY_MS, browserClock, eventWeight, SPEED_MAX, SPEED_MIN } from './playback';
import type { PlaybackClock } from './playback';
import type { SnapshotMap, Trace, TraceEvent } from './trace';

/**
 * Side-by-side race: several array traces replayed under one clock. Every lane
 * pays the same per-event cost as single-algorithm playback (`eventWeight`
 * times `BASE_DELAY_MS`), so the finishing order reflects how much work each
 * algorithm does on the shared input, and every cursor is a pure function of
 * the elapsed race time.
 */

export interface LaneStats {
  compares: number;
  swaps: number;
  /** Element writes: two per swap, one per set. */
  writes: number;
}

export interface RaceEntry {
  id: string;
  name: string;
  trace: Trace<'array'>;
}

export interface LaneState {
  id: string;
  name: string;
  /** 0 = initial state; `i` = state after `events[i - 1]`. */
  cursor: number;
  total: number;
  /** Counts of the work done up to the cursor. */
  stats: LaneStats;
  /** Race time (ms at ×1) at which this lane completes. */
  finishTime: number;
  /** 1-based finishing position once the lane has completed, otherwise null. */
  place: number | null;
}

export interface RaceState {
  /** Elapsed race time in milliseconds at ×1. */
  time: number;
  /** Race time at which the slowest lane completes. */
  duration: number;
  playing: boolean;
  speed: number;
  lanes: readonly LaneState[];
}

interface Lane {
  entry: RaceEntry;
  /** `offsets[i]` is the race time at which the cursor becomes `i`; `offsets[0]` is 0. */
  offsets: number[];
  /** `prefix[i]` is the work counted over the first `i` events. */
  prefix: LaneStats[];
  /** Finishing position, decided by finish time with ties broken by lane order. */
  rank: number;
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

/** A finishing position, spelled. */
export function ordinal(n: number): string {
  return ORDINALS[n - 1] ?? `${String(n)}th`;
}

/** A race time, in the one unit the page shows times in. */
export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

const ZERO: LaneStats = { compares: 0, swaps: 0, writes: 0 };

const EMPTY: RaceState = { time: 0, duration: 0, playing: false, speed: 1, lanes: [] };

function count(stats: LaneStats, event: TraceEvent<'array'>): LaneStats {
  switch (event.type) {
    case 'compare':
      return { ...stats, compares: stats.compares + 1 };
    case 'swap':
      return { ...stats, swaps: stats.swaps + 1, writes: stats.writes + 2 };
    case 'set':
      return { ...stats, writes: stats.writes + 1 };
    default:
      return stats;
  }
}

/** Index of the last offset at or before `time`: the cursor a lane shows at that time. */
export function cursorAt(offsets: readonly number[], time: number): number {
  let lo = 0;
  let hi = offsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((offsets[mid] ?? Infinity) <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function buildLane(entry: RaceEntry): Omit<Lane, 'rank'> {
  const offsets = [0];
  const prefix = [ZERO];
  let time = 0;
  let stats = ZERO;
  for (const event of entry.trace.events) {
    time += BASE_DELAY_MS * eventWeight(event);
    stats = count(stats, event);
    offsets.push(time);
    prefix.push(stats);
  }
  return { entry, offsets, prefix };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

type Listener = (state: RaceState) => void;

export class RaceController {
  private lanes: Lane[] = [];
  private state: RaceState = EMPTY;
  /** Elapsed race time; `state.time` mirrors it whenever a change is published. */
  private time = 0;
  private lastFrame = 0;
  private frame: number | null = null;
  private readonly listeners = new Set<Listener>();
  private readonly clock: PlaybackClock;

  constructor(clock: PlaybackClock = browserClock()) {
    this.clock = clock;
  }

  load(entries: readonly RaceEntry[]): void {
    this.stopFrames();
    const built = entries.map(buildLane);
    const finish = (i: number): number => built[i]?.offsets.at(-1) ?? 0;
    const order = built.map((_, i) => i).sort((a, b) => finish(a) - finish(b) || a - b);
    const ranks = new Map(order.map((laneIndex, position) => [laneIndex, position + 1]));
    this.lanes = built.map((lane, i) => ({ ...lane, rank: ranks.get(i) ?? i + 1 }));
    this.time = 0;
    this.setState({
      time: 0,
      duration: Math.max(0, ...this.lanes.map((_, i) => finish(i))),
      playing: false,
      speed: this.state.speed,
      lanes: this.lanes.map((lane) => this.laneState(lane, cursorAt(lane.offsets, 0))),
    });
  }

  /** Stable reference between changes, as `useSyncExternalStore` requires. */
  getState(): RaceState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Snapshot shown by lane `index` at the published cursor, or null for an unknown lane. */
  laneSnapshot(index: number): SnapshotMap['array'] | null {
    const lane = this.lanes[index];
    const cursor = this.state.lanes[index]?.cursor ?? 0;
    if (!lane) return null;
    if (cursor === 0) return lane.entry.trace.initial;
    return lane.entry.trace.snapshots[cursor - 1] ?? null;
  }

  /** Event that produced lane `index`'s snapshot, or null at its initial state. */
  laneEvent(index: number): TraceEvent<'array'> | null {
    const lane = this.lanes[index];
    const cursor = this.state.lanes[index]?.cursor ?? 0;
    if (!lane || cursor === 0) return null;
    return lane.entry.trace.events[cursor - 1] ?? null;
  }

  play(): void {
    if (this.state.playing || this.lanes.length === 0) return;
    if (this.time >= this.state.duration) return;
    this.lastFrame = this.clock.now();
    this.setState({ ...this.state, playing: true });
    this.requestFrame();
  }

  pause(): void {
    if (!this.state.playing) return;
    this.stopFrames();
    this.state = { ...this.state, playing: false };
    this.publish(true);
  }

  toggle(): void {
    if (this.state.playing) this.pause();
    else this.play();
  }

  /** Jumps to a race time; every lane's cursor follows. */
  seek(time: number): void {
    if (this.lanes.length === 0) return;
    const next = clamp(time, 0, this.state.duration);
    if (next === this.time && next === this.state.time) return;
    this.time = next;
    this.lastFrame = this.clock.now();
    if (this.state.playing && next >= this.state.duration) {
      this.stopFrames();
      this.state = { ...this.state, playing: false };
    }
    this.publish(true);
  }

  /** Moves to the next moment at which any lane's cursor changes. */
  stepForward(): void {
    this.pause();
    let next = Infinity;
    for (const lane of this.lanes) {
      const candidate = lane.offsets[cursorAt(lane.offsets, this.time) + 1];
      if (candidate !== undefined && candidate < next) next = candidate;
    }
    this.seek(next === Infinity ? this.state.duration : next);
  }

  /** Undoes the most recent cursor change in any lane. */
  stepBack(): void {
    this.pause();
    // The latest boundary at or before the current time is where the last change happened...
    let current = 0;
    for (const lane of this.lanes) {
      current = Math.max(current, lane.offsets[cursorAt(lane.offsets, this.time)] ?? 0);
    }
    // ...and the step lands on the latest boundary strictly before it.
    let previous = 0;
    for (const lane of this.lanes) {
      let i = cursorAt(lane.offsets, current);
      while (i > 0 && (lane.offsets[i] ?? 0) >= current) i -= 1;
      previous = Math.max(previous, lane.offsets[i] ?? 0);
    }
    this.seek(previous);
  }

  restart(): void {
    this.pause();
    this.seek(0);
  }

  finish(): void {
    this.pause();
    this.seek(this.state.duration);
  }

  setSpeed(multiplier: number): void {
    const speed = clamp(multiplier, SPEED_MIN, SPEED_MAX);
    if (speed === this.state.speed) return;
    if (this.state.playing) {
      // Settle the time already elapsed at the old speed before switching.
      const now = this.clock.now();
      this.time = Math.min(
        this.state.duration,
        this.time + (now - this.lastFrame) * this.state.speed,
      );
      this.lastFrame = now;
    }
    this.setState({ ...this.state, speed });
  }

  dispose(): void {
    this.stopFrames();
    this.listeners.clear();
  }

  private laneState(lane: Lane, cursor: number): LaneState {
    const total = lane.offsets.length - 1;
    return {
      id: lane.entry.id,
      name: lane.entry.name,
      cursor,
      total,
      stats: lane.prefix[cursor] ?? ZERO,
      finishTime: lane.offsets[total] ?? 0,
      place: cursor === total ? lane.rank : null,
    };
  }

  /** Publishes the cursors for the current time; with `force`, even when no cursor moved. */
  private publish(force: boolean): void {
    let changed = force;
    const lanes = this.lanes.map((lane, i) => {
      const cursor = cursorAt(lane.offsets, this.time);
      const previous = this.state.lanes[i];
      if (previous?.cursor === cursor) return previous;
      changed = true;
      return this.laneState(lane, cursor);
    });
    if (!changed) return;
    this.setState({ ...this.state, time: this.time, lanes });
  }

  private tick = (now: number): void => {
    this.frame = null;
    if (!this.state.playing) return;
    const elapsed = Math.max(0, now - this.lastFrame) * this.state.speed;
    this.lastFrame = now;
    this.time = Math.min(this.state.duration, this.time + elapsed);
    if (this.time >= this.state.duration) {
      this.state = { ...this.state, playing: false };
      this.publish(true);
      return;
    }
    // The time itself is published every frame so the scrubber and readout track it.
    this.publish(elapsed > 0);
    this.requestFrame();
  };

  private requestFrame(): void {
    if (this.frame !== null) return;
    this.frame = this.clock.schedule(this.tick);
  }

  private stopFrames(): void {
    if (this.frame !== null) {
      this.clock.cancel(this.frame);
      this.frame = null;
    }
  }

  private setState(next: RaceState): void {
    this.state = next;
    for (const listener of this.listeners) listener(next);
  }
}

/** What the race page needs to reproduce a race: the input seed and size, and which lanes run. */
export interface RaceConfig {
  /** Null when the URL carries no seed and the page should pick one. */
  seed: number | null;
  size: number;
  /** Algorithm ids in display order; never empty. */
  algorithms: string[];
}

export const RACE_SIZE = { min: 4, max: 40, default: 16 } as const;

/** Largest seed the generators accept: `randomSeed()` returns any unsigned 32-bit value. */
export const MAX_SEED = 0xffffffff;

function parseSeed(raw: string | null): number | null {
  if (raw === null || !/^\d{1,10}$/.test(raw)) return null;
  const seed = Number(raw);
  return seed >= 1 && seed <= MAX_SEED ? seed : null;
}

/** Parses `?seed=&size=&algos=`; anything malformed falls back to the default. */
export function decodeRaceConfig(search: string, known: readonly string[]): RaceConfig {
  const params = new URLSearchParams(search);
  const seed = parseSeed(params.get('seed'));
  const sizeRaw = params.get('size');
  const size =
    sizeRaw !== null && /^\d{1,3}$/.test(sizeRaw)
      ? clamp(Number(sizeRaw), RACE_SIZE.min, RACE_SIZE.max)
      : RACE_SIZE.default;
  const requested = new Set((params.get('algos') ?? '').split(','));
  const algorithms = known.filter((id) => requested.has(id));
  return { seed, size, algorithms: algorithms.length > 0 ? algorithms : [...known] };
}

/** Query string (without the leading `?`); defaults are left out so the plain `/race` link stays short. */
export function encodeRaceConfig(config: RaceConfig, known: readonly string[]): string {
  const params = new URLSearchParams();
  if (config.seed !== null) params.set('seed', String(config.seed));
  if (config.size !== RACE_SIZE.default) params.set('size', String(config.size));
  const selected = known.filter((id) => config.algorithms.includes(id));
  if (selected.length > 0 && selected.length < known.length)
    params.set('algos', selected.join(','));
  return params.toString();
}
