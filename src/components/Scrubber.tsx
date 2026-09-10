import { useState, type CSSProperties } from 'react';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';

/** Width of the slider thumb in `index.css`, needed to sit the tooltip over it. */
const THUMB = 14;

export function Scrubber() {
  const controller = usePlaybackController();
  const { cursor, total } = usePlaybackState();
  const [active, setActive] = useState(false);
  const fraction = total === 0 ? 0 : cursor / total;
  return (
    <div className="relative flex flex-1 items-center gap-3">
      {/*
        The thumb travels between its own half-widths, not the full track, so a tooltip placed at
        a flat percentage drifts off it — by seven pixels at each end, which is the whole point of
        the tooltip at the two places you scrub to most.
      */}
      {active && (
        <span
          className="pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums"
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
        className="range flex-1"
        style={{ '--range-fill': `${String(fraction * 100)}%` } as CSSProperties}
      />
      <span className="text-ink-muted w-20 text-right font-mono text-[11px] tabular-nums">
        {cursor} / {total}
      </span>
    </div>
  );
}
