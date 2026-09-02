import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';

interface ButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  primary?: boolean;
}

function IconButton({ label, onClick, disabled, children, primary }: ButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={
        'border-border rounded-md border px-3 py-1.5 text-sm transition disabled:opacity-40 ' +
        (primary
          ? 'bg-state-pointer text-white hover:brightness-110'
          : 'bg-surface-alt hover:bg-border')
      }
    >
      {children}
    </button>
  );
}

export function PlaybackControls() {
  const controller = usePlaybackController();
  const { cursor, total, playing } = usePlaybackState();
  const atStart = cursor === 0;
  const atEnd = cursor >= total;
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Playback controls">
      <IconButton
        label="Restart"
        onClick={() => {
          controller.restart();
        }}
        disabled={atStart}
      >
        ⏮
      </IconButton>
      <IconButton
        label="Step back"
        onClick={() => {
          controller.stepBack();
        }}
        disabled={atStart}
      >
        ◀
      </IconButton>
      <IconButton
        label={playing ? 'Pause' : 'Play'}
        onClick={() => {
          controller.toggle();
        }}
        disabled={atEnd && !playing}
        primary
      >
        {playing ? '❚❚' : '▶'}
      </IconButton>
      <IconButton
        label="Step forward"
        onClick={() => {
          controller.stepForward();
        }}
        disabled={atEnd}
      >
        ▶︎|
      </IconButton>
      <IconButton
        label="Finish"
        onClick={() => {
          controller.finish();
        }}
        disabled={atEnd}
      >
        ⏭
      </IconButton>
    </div>
  );
}
