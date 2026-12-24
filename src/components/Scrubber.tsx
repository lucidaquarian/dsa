import { useMemo, useState, type CSSProperties } from 'react';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { useSessionStore } from '@/store/sessionStore';
import { RunRibbon } from './RunRibbon';
import { phaseTicks, StepAxis } from './StepAxis';

/** Width of the slider thumb in `index.css`, needed to sit the tooltip over it. */
const THUMB = 14;

export function Scrubber() {
  const controller = usePlaybackController();
  const { cursor, total } = usePlaybackState();
  const trace = useSessionStore((s) => s.trace);
  const [active, setActive] = useState(false);
  const fraction = total === 0 ? 0 : cursor / total;
  // The phases the page marked for itself, where it marked enough of them to read as phases.
  const ticks = useMemo(() => phaseTicks(trace), [trace]);
  return (
    /*
     * Its own row below `lg`. Sharing the pinned transport row with the controls and the speed
     * picker left the track 68px wide at 390px — measured by `scripts/layout-check.mjs`, which is
     * also where the six phase labels of comb sort were found written over each other inside those
     * 68px. The scrubber is the control a thumb reaches for most, so on a phone it gets the width
     * and the buttons keep the row above it.
     */
    <div className="relative flex w-full items-center gap-3 lg:w-auto lg:flex-1">
      {/*
        The thumb travels between its own half-widths, not the full track, so a tooltip placed at
        a flat percentage drifts off it — by seven pixels at each end, which is the whole point of
        the tooltip at the two places you scrub to most.
      */}
      {active && (
        <span
          className="pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] tabular-nums"
          style={{
            left: `calc(${String(fraction * 100)}% + ${String((0.5 - fraction) * THUMB)}px)`,
            background: 'var(--color-ink)',
            color: 'var(--color-surface-raised)',
          }}
          aria-hidden="true"
          data-testid="scrub-tooltip"
        >
          {cursor}
        </span>
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Behind the input, never in place of it: see `RunRibbon`. */}
        <RunRibbon />
        <input
          type="range"
          aria-label="Step"
          min={0}
          max={total}
          step={1}
          value={cursor}
          aria-valuetext={`Step ${String(cursor)} of ${String(total)}`}
          onChange={(e) => {
            controller.pause();
            controller.seek(Number(e.target.value));
          }}
          onPointerDown={() => {
            setActive(true);
          }}
          onPointerUp={() => {
            setActive(false);
          }}
          onPointerEnter={() => {
            setActive(true);
          }}
          onPointerLeave={() => {
            setActive(false);
          }}
          onFocus={() => {
            setActive(true);
          }}
          onBlur={() => {
            setActive(false);
          }}
          className="range range-ribbon relative w-full"
          style={{ '--range-fill': `${String(fraction * 100)}%` } as CSSProperties}
        />
        <StepAxis ticks={ticks} total={total} thumb={THUMB} />
      </div>
    </div>
  );
}
