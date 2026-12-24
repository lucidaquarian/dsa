import { useMemo } from 'react';
import type { Trace } from '@/engine/trace';

export interface Tick {
  /** The step the phase starts at, which is the cursor value after that event. */
  at: number;
  label: string;
}

/**
 * What a label occupies, in pixels: a fixed part and a part per character.
 *
 * Measured over all 376 labels the catalogue draws at 390px, which is where the track is the
 * width of the screen rather than of a card. The widest label at each length runs 3 chars 25px,
 * 5 chars 35px, 7 chars 49px, 9 chars 57px, 12 chars 70px — an affine series, not a proportional
 * one, because about 12px of every label is its `pl-1` and its rule rather than its text. A
 * per-character figure alone cannot say that, and underestimating a short label by those 12px is
 * what left 'len 1' on 'len 2' and 'level 0' on 'level 1' after the flip was accounted for.
 *
 * `12 + 5.5 * length` px covers every label measured, the widest glyphs included — 'DFS' and
 * 'k=4' are the worst per character, at about 3% of the track each. Over-reserving is the safe
 * direction: it hides a label below `lg` and `lg:inline` gives it back above.
 */
const LABEL_PADDING = 12;
const PER_CHARACTER = 5.5;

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
 * Past four fifths of the way along, a label hung to the right of its tick runs out of the
 * panel, so it hangs to the left of it instead.
 *
 * It lives beside the crowding rule because both are statements about the same geometry, and
 * when only the renderer knew about it the two disagreed: the rule reserved room to the right
 * of every tick, the renderer then drew the late ones to the left, and the label landed on its
 * neighbour. Sieve of Eratosthenes put 'cross 7' on top of 'cross 5' that way.
 */
export const FLIP_AFTER = 0.82;

/**
 * The two tracks the axis has to fit labels into, in pixels, each the narrowest of its regime.
 *
 * Not the window: the track is what is left of the card after the code pane, so it does not grow
 * with the screen monotonically. Measured — 390px window gives a 274px track, 768px gives 652px,
 * and then `lg` brings the 352px pane in and 1024px gives **481px**, narrower than the tablet it
 * succeeds. So the worst wide case is the first wide one, and checking 1280px would have missed
 * it.
 */
export const TRACK_NARROW = 274;
export const TRACK_WIDE = 481;

/** Where a label sits on a track of `track` pixels, as a fraction of it, flip included. */
function span(
  tick: Tick,
  total: number,
  track: number,
): { pc: number; start: number; end: number } {
  const pc = tick.at / total;
  const width = (LABEL_PADDING + tick.label.length * PER_CHARACTER) / track;
  const start = pc > FLIP_AFTER ? pc - width : pc;
  return { pc, start, end: start + width };
}

/** The ticks that would be written over an earlier one on a track this wide. */
function crowdedOn(ticks: Tick[], total: number, track: number): Set<number> {
  const crowded = new Set<number>();
  let lastEnd = -Infinity;
  ticks.forEach((tick, i) => {
    const { start, end } = span(tick, total, track);
    if (start < lastEnd) crowded.add(i);
    else lastEnd = end;
  });
  // One label is not an axis, for the same reason one phase is not: it names a boundary without
  // dividing anything. Where crowding leaves fewer than two standing, this regime draws none.
  if (ticks.length - crowded.size < 2) ticks.forEach((_, i) => crowded.add(i));
  return crowded;
}

/**
 * Which labels the axis can draw without writing them over each other.
 *
 * Crowding is a property of where the phases fall, not of the screen: comb sort's first three
 * gaps are all inside the first fifth of its run, and at 390px — where the track is the width
 * of the screen rather than of a card — three labels in 70px are written over each other.
 * Measured by `scripts/layout-check.mjs`, which reads the label boxes out of Chromium.
 *
 * What is compared is the space each label occupies, not the distance between their ticks. A
 * flat 9% gap was wrong for every label that is not six characters — `bucket-sort`'s 'sort
 * buckets' and 'read out' sat eighteen pixels on top of each other at 390px. Charging the gap to
 * the left label's width fixed that pair and no other: it still assumed both labels hang the same
 * way, so a non-flipped label followed by a flipped one reserved one label's room where two
 * labels' worth was needed. Asking each label where it starts and ends is what answers all of
 * them.
 *
 * It is answered twice, once per regime, because `lg:inline` used to give every crowded label
 * back above the breakpoint on the assumption that a wide track cannot crowd. It can: seven pages
 * overlapped at 1280px and two still did at 1920px. A label too wide for `TRACK_WIDE` is dropped
 * at every width; one that fits there but not on a phone keeps the old `hidden lg:inline`. The
 * sets nest, since the wide track reserves strictly less room than the narrow one.
 *
 * Exported because the catalogue-wide check is arithmetic, not a browser: `tests/components/
 * stepAxis.test.ts` runs it over every page's phases rather than the handful a browser pass
 * can afford to load.
 */
export function placeTicks(
  ticks: Tick[],
  total: number,
): (Tick & { pc: number; crowded: boolean; crowdedWide: boolean })[] {
  const within = ticks.filter((tick) => tick.at <= total);
  const narrow = crowdedOn(within, total, TRACK_NARROW);
  const wide = crowdedOn(within, total, TRACK_WIDE);
  return within.map((tick, i) => ({
    ...tick,
    pc: tick.at / total,
    crowded: narrow.has(i),
    crowdedWide: wide.has(i),
  }));
}

/**
 * The labels under the scrubber.
 *
 * Positioned with the same arithmetic as the scrub tooltip: the thumb travels between its own
 * half-widths rather than the full track, so a tick placed at a flat percentage sits seven pixels
 * off the step it names at each end — and the ends are where the phases are.
 */
export function StepAxis({ ticks, total, thumb }: { ticks: Tick[]; total: number; thumb: number }) {
  const placed = useMemo(() => placeTicks(ticks, total), [ticks, total]);
  if (total === 0 || placed.length === 0) return null;
  return (
    <div className="relative h-[13px]" aria-hidden="true" data-testid="step-axis">
      {placed.map((tick) => {
        const flip = tick.pc > FLIP_AFTER;
        return (
          <span
            key={`${String(tick.at)}-${tick.label}`}
            className={
              'border-border-strong text-ink-muted absolute top-0 text-[11px] whitespace-nowrap ' +
              (flip ? '-translate-x-full border-r pr-1' : 'border-l pl-1') +
              (tick.crowdedWide ? ' hidden' : tick.crowded ? ' hidden lg:inline' : '')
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
