import { useMemo } from 'react';
import type { Trace } from '@/engine/trace';

export interface Tick {
  /** The step the phase starts at, which is the cursor value after that event. */
  at: number;
  label: string;
}

/**
 * One character's share of a phone's track, measured: the old flat 9% over the six characters
 * it was calibrated for.
 */
const PER_CHARACTER = 0.015;

/** The most ticks a 240px-wide axis can label without the words running into each other. */
const MOST = 8;

/**
 * Every `MOST`th phase of a longer run, keeping the first and the last.
 *
 * A run with more phases than the axis can label used to get no axis at all, which is the worst
 * of the three things it could do: the labels do not fit, so either some of them go or all of
 * them do, and all of them going tells the reader nothing while looking exactly like a page that
 * never named a phase. Comb sort at the top of its own schema reaches eleven gaps and went
 * silent; `knuth-optimization` carried a hand-computed `n - 1 <= 8` guard so it could choose to
 * go plain rather than be blanked, which is the clearest sign the behaviour was wrong — a page
 * should not have to know this number.
 *
 * Thinned by index rather than by position, so what survives is every second or third phase of
 * the sequence the page named — 'gap 30 | gap 17 | gap 10 | gap 5 | gap 2 | gap 1' — rather than
 * a set chosen by where the run happened to be slow. The ends are kept because they are the two
 * the reader can check against the scrubber's own ends.
 */
function thin(ticks: Tick[]): Tick[] {
  if (ticks.length <= MOST) return ticks;
  const last = ticks.length - 1;
  const kept: Tick[] = [];
  for (let i = 0; i < MOST; i++) {
    const tick = ticks[Math.round((i * last) / (MOST - 1))];
    if (tick) kept.push(tick);
  }
  return kept;
}

/** A pass that repeats its own label is the same phase carrying on, so it is named once. */
function collapse(ticks: Tick[]): Tick[] {
  return ticks.filter((tick, i, all) => i === 0 || all[i - 1]?.label !== tick.label);
}

/**
 * The phases of a run, taken from the steps that name one.
 *
 * A page marks a place in its algorithm with `t.phase(...)` — 'gap 7', 'runs of 2', 'size 3' — and
 * the axis labels the scrubber with them, so a position on it is a place in the algorithm rather
 * than a fraction of a trace.
 *
 * This used to read `t.note(...)`, which is the general per-step marker, on the rule that two to
 * eight notes with distinct texts had to be a phase structure. That rule is not sound, and
 * measuring it is what showed it: swept over seeds 1 to 6, 18 of the 39 pages it labelled had an
 * axis on some inputs and not others, because a step marker that happens to fire two or three
 * times in a run is indistinguishable from a phase from the outside. `prime-factorisation` read
 * 'skip 3 | skip 4 | skip 6 | skip 7 | skip 8 | skip 9' at seed 2 and nothing at seed 1; others
 * read 'skip | done' or 'union | swap | union'. No count can tell the two apart, so the page says
 * which it means.
 *
 * What is left here is the arithmetic the axis still needs: an opening phase at step 1 says
 * nothing the left end does not, a repeated label is the same phase carrying on, and a run with
 * more phases than fit under a slider is thinned down to the ones that do.
 */
export function phaseTicks(trace: Trace | null): Tick[] {
  if (!trace) return [];
  const notes: Tick[] = [];
  trace.events.forEach((event, i) => {
    if (event.type !== 'note') return;
    // Only a step that says it names a place. A plain note is a marker and is drawn nowhere.
    if ((event as { phase?: unknown }).phase !== true) return;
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
  // One phase is not a structure to label, and one label repeated is one phase. Neither is a
  // judgement about what the page meant any more — the page said these are phases.
  if (phases.length < 2 || distinct < 2) return [];
  // Collapsed before thinning, because comb sort's second 'gap 1' pass is not a phase competing
  // for one of the eight places; and again after, because thinning can drop what stood between
  // two passes that share a label and leave them side by side.
  return collapse(thin(collapse(phases)));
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
     * above it, which is the one place a percentage can stand in for a measurement: on a phone's
     * track a character is about 1.5% of the width, and on a desktop's it is far less, so nothing
     * legible is lost at the top end. The tick is dropped whole rather than left as a bare rule,
     * because a rule with no word against it says less than the gap it leaves.
     *
     * The gap is the width of the label that has to fit in it, not a flat figure. It was 9% for
     * every label, which is right for about six characters and wrong for the rest — labels run to
     * twelve. `bucket-sort`'s "sort buckets" and "read out" sat eighteen pixels on top of each
     * other at 390px, and the check never saw it because it only ever loaded `comb-sort`, whose
     * labels are short. Nine percent is now simply the six-character case.
     */
    const out: (Tick & { pc: number; crowded: boolean })[] = [];
    let lastKept = -1;
    let lastLabel = '';
    for (const tick of ticks) {
      if (tick.at > total) continue;
      const pc = tick.at / total;
      const crowded = lastKept >= 0 && pc - lastKept < lastLabel.length * PER_CHARACTER;
      if (!crowded) {
        lastKept = pc;
        lastLabel = tick.label;
      }
      out.push({ ...tick, pc, crowded });
    }
    // One label is not an axis, for the same reason one phase is not: it names a boundary
    // without dividing anything. Where crowding leaves fewer than two standing, the narrow
    // screen gets none and the wide screen still gets them all.
    if (out.filter((tick) => !tick.crowded).length < 2) {
      return out.map((tick) => ({ ...tick, crowded: true }));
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
