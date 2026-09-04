import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';

export function Scrubber() {
  const controller = usePlaybackController();
  const { cursor, total } = usePlaybackState();
  return (
    <label className="flex flex-1 items-center gap-3 text-xs">
      <input
        type="range"
        aria-label="Step"
        min={0}
        max={total}
        step={1}
        value={cursor}
        aria-valuetext={`Step ${cursor} of ${total}`}
        onChange={(e) => {
          controller.pause();
          controller.seek(Number(e.target.value));
        }}
        className="range flex-1"
      />
      <span className="text-ink-muted w-20 text-right font-mono text-[11px] tabular-nums">
        {cursor} / {total}
      </span>
    </label>
  );
}
