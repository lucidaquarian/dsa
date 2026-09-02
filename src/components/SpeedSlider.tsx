import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

export function SpeedSlider() {
  const controller = usePlaybackController();
  const { speed } = usePlaybackState();
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="text-ink-muted">Speed</span>
      <select
        aria-label="Speed"
        value={speed}
        onChange={(e) => {
          controller.setSpeed(Number(e.target.value));
        }}
        className="border-border bg-surface-alt rounded-md border px-2 py-1 text-sm"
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
