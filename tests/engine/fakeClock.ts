import type { PlaybackClock } from '@/engine/playback';

/** Deterministic clock: time only moves when `advance` is called. */
export function createFakeClock(): PlaybackClock & {
  advance(ms: number): void;
  pending(): number;
} {
  let time = 0;
  let nextHandle = 1;
  const callbacks = new Map<number, (t: number) => void>();
  return {
    now: () => time,
    schedule(cb) {
      const h = nextHandle++;
      callbacks.set(h, cb);
      return h;
    },
    cancel(h) {
      callbacks.delete(h);
    },
    pending: () => callbacks.size,
    /** Advances time in 16 ms frames, running scheduled callbacks as it goes. */
    advance(ms) {
      const end = time + ms;
      while (time < end) {
        time = Math.min(end, time + 16);
        const due = [...callbacks.entries()];
        callbacks.clear();
        for (const [, cb] of due) cb(time);
      }
    },
  };
}
