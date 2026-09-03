import type { HashTracer } from '@/engine/tracer';

/** Summary shown after every placement: how full the table is and how bad the worst chain is. */
export function chainStats(t: HashTracer): {
  load: string;
  collisions: number;
  longest: number;
  empty: number;
} {
  let collisions = 0;
  let longest = 0;
  let empty = 0;
  for (let i = 0; i < t.capacity; i++) {
    const len = t.bucket(i).length;
    if (len === 0) empty++;
    if (len > 1) collisions += len - 1;
    longest = Math.max(longest, len);
  }
  return { load: (t.size / t.capacity).toFixed(2), collisions, longest, empty };
}

/** Marks every bucket that holds more than one entry. */
export function markCollisions(t: HashTracer): void {
  const crowded: number[] = [];
  for (let i = 0; i < t.capacity; i++) if (t.bucket(i).length > 1) crowded.push(i);
  t.highlightSlot(crowded, 'error');
}
