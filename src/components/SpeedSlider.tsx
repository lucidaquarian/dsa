import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

interface SpeedSelectProps {
  speed: number;
  onChange: (speed: number) => void;
}

/** Speed multiplier picker, bound to whatever drives it. */
export function SpeedSelect({ speed, onChange }: SpeedSelectProps) {
  return (
    <label className="flex items-center gap-2 text-[13px]">
      <span className="text-ink-muted">Speed</span>
      <select
        aria-label="Speed"
        value={speed}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
        className="field pointer-coarse:min-h-11 px-2 py-1 font-mono text-[13px]"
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

/** Speed picker bound to the session's playback controller. */
export function SpeedSlider() {
  const controller = usePlaybackController();
  const { speed } = usePlaybackState();
  return (
    <SpeedSelect
      speed={speed}
      onChange={(s) => {
        controller.setSpeed(s);
      }}
    />
  );
}
