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
        primary
          ? 'bg-accent flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm transition hover:brightness-110 disabled:opacity-40'
          : 'text-ink hover:bg-surface-alt flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-35 disabled:hover:bg-transparent'
      }
    >
      <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

const ICONS = {
  restart: <path d="M2 2h2v12H2zM14 2v12L5 8z" />,
  back: <path d="M12 2v12L4 8z" />,
  play: <path d="M4 2l10 6-10 6z" />,
  pause: <path d="M3 2h4v12H3zM9 2h4v12H9z" />,
  forward: <path d="M4 2v12l8-6z" />,
  finish: <path d="M12 2h2v12h-2zM2 2v12l9-6z" />,
};

export function PlaybackControls() {
  const controller = usePlaybackController();
  const { cursor, total, playing } = usePlaybackState();
  const atStart = cursor === 0;
  const atEnd = cursor >= total;
  return (
    <div
      className="border-border bg-surface-raised flex items-center gap-1 rounded-full border px-1.5 py-1 shadow-sm"
      role="group"
      aria-label="Playback controls"
    >
      <IconButton
        label="Restart"
        onClick={() => {
          controller.restart();
        }}
        disabled={atStart}
      >
        {ICONS.restart}
      </IconButton>
      <IconButton
        label="Step back"
        onClick={() => {
          controller.stepBack();
        }}
        disabled={atStart}
      >
        {ICONS.back}
      </IconButton>
      <IconButton
        label={playing ? 'Pause' : 'Play'}
        onClick={() => {
          controller.toggle();
        }}
        disabled={atEnd && !playing}
        primary
      >
        {playing ? ICONS.pause : ICONS.play}
      </IconButton>
      <IconButton
        label="Step forward"
        onClick={() => {
          controller.stepForward();
        }}
        disabled={atEnd}
      >
        {ICONS.forward}
      </IconButton>
      <IconButton
        label="Finish"
        onClick={() => {
          controller.finish();
        }}
        disabled={atEnd}
      >
        {ICONS.finish}
      </IconButton>
    </div>
  );
}
