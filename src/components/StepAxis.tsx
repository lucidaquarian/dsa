import { useMemo } from 'react';
import type { Trace } from '@/engine/trace';

export interface Tick {
  /** The step the phase starts at, which is the cursor value after that event. */
  at: number;
  label: string;
}

/** The most ticks a 240px-wide axis can label without the words running into each other. */
const MOST = 8;

/**
 * The phases of a run, taken from the `note` events the page already emits.
 *
 * A page marks its own turning points with `t.note(...)` — "gap 7", "runs of 2", "two children" —
 * and nothing read them. They make the axis mean something: a position on it is a place in the
 * algorithm rather than a fraction of a trace.
 *
 * Measured across all 299 pages at seed 1: 122 emit no note at all, 75 emit exactly one — almost
 * always 'start', at a step the axis's own left end already is — and the rest emit between two and
 * a hundred and nine. Of those, the pages whose notes read as phases are the minority: 29 of the
 * 299 end up labelled. The others emit a note per step — 'move' thirty-one times on
 * tower-of-hanoi, 'push' seventeen times on a-star — which is a step marker, and an axis
 * labelled 'push, push, push' is worse than one labelled nothing. So the ticks appear where the
 * notes are phases and the axis is left plain everywhere else; making the other pages name their
 * phases is a content pass, not a layout one.
 */
export function phaseTicks(trace: Trace | null): Tick[] {
  if (!trace) return [];
  const notes: Tick[] = [];
  trace.events.forEach((event, i) => {
    if (event.type !== 'note') return;
    const text = (event as { text?: unknown }).text;
    if (typeof text !== 'string' || text === '') return;
    // `i + 1` because the cursor counts states, not events: the note's effect is visible at the
    // step after it. A note on the first event marks step 1, not step 0.
    notes.push({ at: i + 1, label: text });
  });
  // The first note is usually the opening 'start'/'setup', at a step the axis's left end already
  // is. Dropped before the count, so a page with 'start' plus two phases still gets its ticks.
  const phases = notes.filter((tick) => tick.at > 1);
  const distinct = new Set(phases.map((tick) => tick.label)).size;
  // Counted before the collapse below, deliberately: a page that says 'push' seventeen times has
  // seventeen markers and no phases, and collapsing first would let it in as 'push, goal' — two
  // ticks claiming a structure the run does not have. Measured, collapsing first takes the
  // labelled set from 29 pages to 48, and the nineteen it adds are all of that kind.
  if (phases.length < 2 || phases.length > MOST || distinct < 2) return [];
  // Among the pages that are in, a pass that repeats its own label — comb sort's second 'gap 1'
  // pass — is the same phase carrying on, and printing the word twice over crowds the one tick
  // that meant something without saying anything new.
  return phases.filter((tick, i, all) => i === 0 || all[i - 1]?.label !== tick.label);
}

/**
 * The labels under the scrubber.
 *
 * Positioned with the same arithmetic as the scrub tooltip: the thumb travels between its own
 * half-widths rather than the full track, so a tick placed at a flat percentage sits seven pixels
 * off the step it names at each end — and the ends are where the phases are.
 */
export function StepAxis({ ticks, total, thumb }: { ticks: Tick[]; total: number; thumb: number }) {
  const placed = useMemo(() => {
    /*
     * Crowding is a property of where the phases fall, not of the screen: comb sort's first three
     * gaps are all inside the first fifth of its run, and at 390px — where the track is the width
     * of the screen rather than of a card — three labels in 70px are written over each other.
     * Measured by `scripts/layout-check.mjs`, which reads the label boxes out of Chromium.
     *
     * So a label closer than a label's width to the last one kept is dropped below `lg` and kept
     * above it, which is the one place a percentage can stand in for a measurement: 9% of a
     * phone's track is about the 32px a label needs, and 9% of a desktop's is far more than it,
     * so nothing legible is lost at the top end. The tick is dropped whole rather than left as a
     * bare rule, because a rule with no word against it says less than the gap it leaves.
     */
    const out: (Tick & { pc: number; crowded: boolean })[] = [];
    let lastKept = -1;
    for (const tick of ticks) {
      if (tick.at > total) continue;
      const pc = tick.at / total;
      const crowded = lastKept >= 0 && pc - lastKept < 0.09;
      if (!crowded) lastKept = pc;
      out.push({ ...tick, pc, crowded });
    }
    return out;
  }, [ticks, total]);
  if (total === 0 || placed.length === 0) return null;
  return (
    <div className="relative h-[13px]" aria-hidden="true" data-testid="step-axis">
      {placed.map((tick) => {
        // Past four fifths of the way along, a label hung to the right of its tick runs out of
        // the panel, so it hangs to the left of it instead.
        const flip = tick.pc > 0.82;
        return (
          <span
            key={`${String(tick.at)}-${tick.label}`}
            className={
              'border-border-strong text-ink-muted absolute top-0 text-[10px] whitespace-nowrap ' +
              (flip ? '-translate-x-full border-r pr-1' : 'border-l pl-1') +
              (tick.crowded ? ' hidden lg:inline' : '')
            }
            style={{
              left: `calc(${String(tick.pc * 100)}% + ${String((0.5 - tick.pc) * thumb)}px)`,
            }}
            data-tick-at={tick.at}
          >
            {tick.label}
          </span>
        );
      })}
    </div>
  );
}
