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
      // A finger needs 44px and a cursor does not, so the size follows the pointer rather than
      // the width — the same rule `index.css` already applies to the scrubber and the `.tap`
      // rows. These are the controls a reader presses while watching, and they were the ones
      // the touch audit never reached: 36px for play and 32px for the rest.
      className={
        primary
          ? 'bg-accent pointer-coarse:h-11 pointer-coarse:w-11 flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm transition hover:brightness-110 disabled:opacity-40'
          : 'text-ink hover:bg-surface-alt pointer-coarse:h-11 pointer-coarse:w-11 flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-35 disabled:hover:bg-transparent'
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

export interface TransportProps {
  atStart: boolean;
  atEnd: boolean;
  playing: boolean;
  onRestart: () => void;
  onStepBack: () => void;
  onToggle: () => void;
  onStepForward: () => void;
  onFinish: () => void;
}

/** The restart / step / play / finish button row, bound to whatever drives it. */
export function TransportControls(props: TransportProps) {
  const { atStart, atEnd, playing } = props;
  return (
    <div
      className="border-border bg-surface-raised flex items-center gap-1 rounded-full border px-1.5 py-1 shadow-sm"
      role="group"
      aria-label="Playback controls"
    >
      <IconButton label="Restart" onClick={props.onRestart} disabled={atStart}>
        {ICONS.restart}
      </IconButton>
      <IconButton label="Step back" onClick={props.onStepBack} disabled={atStart}>
        {ICONS.back}
      </IconButton>
      <IconButton
        label={playing ? 'Pause' : 'Play'}
        onClick={props.onToggle}
        disabled={atEnd && !playing}
        primary
      >
        {playing ? ICONS.pause : ICONS.play}
      </IconButton>
      <IconButton label="Step forward" onClick={props.onStepForward} disabled={atEnd}>
        {ICONS.forward}
      </IconButton>
      <IconButton label="Finish" onClick={props.onFinish} disabled={atEnd}>
        {ICONS.finish}
      </IconButton>
    </div>
  );
}

/** Transport controls bound to the session's playback controller. */
export function PlaybackControls() {
  const controller = usePlaybackController();
  const { cursor, total, playing } = usePlaybackState();
  return (
    <TransportControls
      atStart={cursor === 0}
      atEnd={cursor >= total}
      playing={playing}
      onRestart={() => {
        controller.restart();
      }}
      onStepBack={() => {
        controller.stepBack();
      }}
      onToggle={() => {
        controller.toggle();
      }}
      onStepForward={() => {
        controller.stepForward();
      }}
      onFinish={() => {
        controller.finish();
      }}
    />
  );
}
