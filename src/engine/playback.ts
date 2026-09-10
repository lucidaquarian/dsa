import type { SnapshotMap, Trace, TraceEvent, TracedKind } from './trace';

export interface PlaybackState {
  /** 0 = initial state; `i` = state after `events[i - 1]`. Range: 0..total. */
  cursor: number;
  /** Number of events in the loaded trace. */
  total: number;
  playing: boolean;
  /** Speed multiplier, clamped to [SPEED_MIN, SPEED_MAX]. */
  speed: number;
}

/** Injectable timing so the controller is testable without a browser. */
export interface PlaybackClock {
  now(): number;
  schedule(callback: (time: number) => void): number;
  cancel(handle: number): void;
}

export const BASE_DELAY_MS = 600;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 8;

/**
 * Most steps a single frame may consume. Normal playback never comes close: the shortest step is
 * BASE_DELAY_MS * 0.3 / 8, about 22ms at the fastest speed and lightest event, so a 60Hz frame
 * covers one step and a badly janked frame two or three. Reaching four means the clock, not the
 * renderer, jumped — which is what a backgrounded tab does.
 */
const MAX_STEPS_PER_FRAME = 4;

/** Default duration multipliers by event type. Events may override with `duration`. */
export const DEFAULT_WEIGHTS: Readonly<Record<string, number>> = {
  swap: 1.5,
  set: 1.2,
  compare: 1,
  markSorted: 1,
  highlight: 1,
  range: 0.6,
  pointer: 0.4,
  note: 1,
  auxiliary: 0.8,
  aux: 0.8,
  clear: 0.3,
};

export function eventWeight(event: { type: string; duration?: number }): number {
  if (event.duration !== undefined) return event.duration;
  return DEFAULT_WEIGHTS[event.type] ?? 1;
}

export function browserClock(): PlaybackClock {
  return {
    now: () => performance.now(),
    schedule: (cb) => requestAnimationFrame(cb),
    cancel: (h) => {
      cancelAnimationFrame(h);
    },
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

type Listener = (state: PlaybackState) => void;

/**
 * Pure playback cursor over a trace. Uses frame callbacks and timestamps so
 * pausing is exact and speed changes apply mid-step without restarting.
 */
export class PlaybackController<K extends TracedKind = TracedKind> {
  private trace: Trace<K> | null = null;
  private state: PlaybackState = { cursor: 0, total: 0, playing: false, speed: 1 };
  private readonly listeners = new Set<Listener>();
  private readonly clock: PlaybackClock;
  private frame: number | null = null;
  /** Timestamp at which the current step began. */
  private stepStart = 0;
  /** Forward gate: the cursor never advances past this value while set (quiz mode). */
  private limit: number | null = null;

  constructor(clock: PlaybackClock = browserClock()) {
    this.clock = clock;
  }

  load(trace: Trace<K>): void {
    this.stopFrames();
    this.trace = trace;
    this.limit = null;
    this.setState({
      cursor: 0,
      total: trace.events.length,
      playing: false,
      speed: this.state.speed,
    });
  }

  getTrace(): Trace<K> | null {
    return this.trace;
  }

  /** Stable reference between changes, as `useSyncExternalStore` requires. */
  getState(): PlaybackState {
    return this.state;
  }

  /** Snapshot at the cursor, or null if nothing is loaded. */
  currentSnapshot(): SnapshotMap[K] | null {
    if (!this.trace) return null;
    const { cursor } = this.state;
    if (cursor === 0) return this.trace.initial;
    return this.trace.snapshots[cursor - 1] ?? null;
  }

  /** Event that produced the current snapshot, or null at the initial state. */
  currentEvent(): TraceEvent<K> | null {
    if (!this.trace || this.state.cursor === 0) return null;
    return this.trace.events[this.state.cursor - 1] ?? null;
  }

  /**
   * Narration for the current position: the message of the most recent event
   * at or before the cursor that has one. Narration persists across events
   * that carry no message (pointer moves, clears).
   */
  currentMessage(): string | null {
    if (!this.trace) return null;
    for (let i = this.state.cursor - 1; i >= 0; i--) {
      const message = this.trace.events[i]?.message;
      if (message !== undefined) return message;
    }
    return null;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Holds the cursor at `index` until released with null; a cursor already past it stays put. */
  setLimit(index: number | null): void {
    this.limit = index === null ? null : clamp(Math.round(index), 0, this.state.total);
    if (this.limit !== null && this.state.playing && this.state.cursor >= this.limit) this.pause();
  }

  getLimit(): number | null {
    return this.limit;
  }

  private ceiling(): number {
    return this.limit === null ? this.state.total : Math.min(this.limit, this.state.total);
  }

  play(): void {
    if (!this.trace || this.state.playing) return;
    if (this.state.cursor >= this.ceiling()) return;
    this.stepStart = this.clock.now();
    this.setState({ ...this.state, playing: true });
    this.requestFrame();
  }

  pause(): void {
    if (!this.state.playing) return;
    this.stopFrames();
    this.setState({ ...this.state, playing: false });
  }

  toggle(): void {
    if (this.state.playing) this.pause();
    else this.play();
  }

  stepForward(): void {
    this.pause();
    this.seek(this.state.cursor + 1);
  }

  stepBack(): void {
    this.pause();
    this.seek(this.state.cursor - 1);
  }

  seek(index: number): void {
    if (!this.trace) return;
    const target = clamp(Math.round(index), 0, this.state.total);
    // The gate only holds forward motion; stepping back below it is always allowed.
    const cursor =
      target > this.state.cursor
        ? Math.min(target, Math.max(this.ceiling(), this.state.cursor))
        : target;
    if (cursor === this.state.cursor) return;
    this.stepStart = this.clock.now();
    this.setState({ ...this.state, cursor });
    if (this.state.playing && cursor >= this.ceiling()) this.pause();
  }

  restart(): void {
    this.pause();
    this.seek(0);
  }

  finish(): void {
    this.pause();
    this.seek(this.state.total);
  }

  setSpeed(multiplier: number): void {
    const speed = clamp(multiplier, SPEED_MIN, SPEED_MAX);
    if (speed === this.state.speed) return;
    if (this.state.playing) {
      // Preserve the fraction of the current step already elapsed.
      const now = this.clock.now();
      const oldDelay = this.currentDelay();
      const progress = oldDelay > 0 ? clamp((now - this.stepStart) / oldDelay, 0, 1) : 0;
      this.setState({ ...this.state, speed });
      this.stepStart = now - progress * this.currentDelay();
      return;
    }
    this.setState({ ...this.state, speed });
  }

  /** Milliseconds the step from the current cursor to the next should last. */
  currentDelay(): number {
    if (!this.trace) return BASE_DELAY_MS;
    const next = this.trace.events[this.state.cursor];
    const weight = next ? eventWeight(next) : 1;
    return (BASE_DELAY_MS * weight) / this.state.speed;
  }

  dispose(): void {
    this.stopFrames();
    this.listeners.clear();
  }

  private tick = (time: number): void => {
    this.frame = null;
    if (!this.state.playing) return;
    let cursor = this.state.cursor;
    let advanced = false;
    let steps = 0;
    const ceiling = this.ceiling();
    while (
      cursor < ceiling &&
      steps < MAX_STEPS_PER_FRAME &&
      time - this.stepStart >= this.currentDelayAt(cursor)
    ) {
      this.stepStart += this.currentDelayAt(cursor);
      cursor += 1;
      steps += 1;
      advanced = true;
    }
    // Hitting the cap means the clock ran on without us — a hidden tab gets no frames at all, so
    // the first one back can be many seconds late. Resynchronise instead of replaying the backlog:
    // the point of the animation is to be watched, and thirty seconds away should not silently
    // consume fifty steps. Playback simply carries on from here at its normal pace.
    if (steps === MAX_STEPS_PER_FRAME) this.stepStart = time;
    if (advanced) this.setState({ ...this.state, cursor });
    if (cursor >= ceiling) {
      this.setState({ ...this.state, playing: false });
      return;
    }
    this.requestFrame();
  };

  private currentDelayAt(cursor: number): number {
    if (!this.trace) return BASE_DELAY_MS;
    const next = this.trace.events[cursor];
    const weight = next ? eventWeight(next) : 1;
    return (BASE_DELAY_MS * weight) / this.state.speed;
  }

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

  private setState(next: PlaybackState): void {
    this.state = next;
    for (const listener of this.listeners) listener(next);
  }
}
