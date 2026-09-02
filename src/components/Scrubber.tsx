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
        onChange={(e) => {
          controller.pause();
          controller.seek(Number(e.target.value));
        }}
        className="flex-1 accent-(--color-state-pointer)"
      />
      <span className="text-ink-muted w-24 text-right tabular-nums">
        {cursor} / {total}
      </span>
    </label>
  );
}
