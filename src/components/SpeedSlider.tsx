import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

/** `×¼` reads better than `×0.25` at 11px, and the fractions are the two that need it. */
const SPEED_LABELS: Record<number, string> = { 0.25: '×¼', 0.5: '×½' };
const speedLabel = (s: number) => SPEED_LABELS[s] ?? `×${String(s)}`;

interface SpeedSelectProps {
  speed: number;
  onChange: (speed: number) => void;
}

/**
 * Speed multiplier picker as a dropdown, bound to whatever drives it.
 *
 * The race page keeps this form: it sets one speed for the whole race from a settings row, where
 * a six-button group would outweigh everything beside it.
 */
export function SpeedSelect({ speed, onChange }: SpeedSelectProps) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="text-ink-muted">Speed</span>
      <select
        aria-label="Speed"
        value={speed}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
        className="field px-2 py-1 font-mono text-xs"
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            ×{s}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Speed as a row of pills, bound to the session's playback controller.
 *
 * On the algorithm page the speed is something you change while watching, often more than once,
 * and a dropdown costs three interactions — open, read, pick — for a value you can see and hit
 * in one. The buttons are radios so the current speed is readable without opening anything, and
 * arrow keys move between them the way a radio group should.
 */
export function SpeedSlider() {
  const controller = usePlaybackController();
  const { speed } = usePlaybackState();
  return (
    <div
      role="radiogroup"
      aria-label="Speed"
      className="bg-surface-alt flex shrink-0 items-center gap-0.5 rounded-lg p-[3px]"
    >
      {SPEEDS.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={speed === s}
          aria-label={`Speed ${String(s)} times`}
          tabIndex={speed === s ? 0 : -1}
          onClick={() => {
            controller.setSpeed(s);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            // Without this the window handler would also step the playback cursor.
            e.stopPropagation();
            const step = e.key === 'ArrowRight' ? 1 : SPEEDS.length - 1;
            const next = SPEEDS[(SPEEDS.indexOf(s) + step) % SPEEDS.length];
            if (next !== undefined) controller.setSpeed(next);
          }}
          className={
            'pointer-coarse:px-3 pointer-coarse:py-3.5 rounded-md px-1.5 py-1 font-mono ' +
            'text-[11px] font-medium transition-colors ' +
            (speed === s ? 'bg-surface-raised text-ink shadow-sm' : 'text-ink-muted hover:text-ink')
          }
        >
          {speedLabel(s)}
        </button>
      ))}
    </div>
  );
}
