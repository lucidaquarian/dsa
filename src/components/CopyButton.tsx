import { useEffect, useState } from 'react';

interface Props {
  /** The text put on the clipboard. */
  text: string;
  /** Names what is being copied, for the button's accessible name. */
  label: string;
}

/**
 * Copies `text`, and says so for a moment afterwards.
 *
 * Failure is reported rather than swallowed: the clipboard is behind a permission, and a button
 * that silently does nothing on a page where copying is the whole point is worse than one that
 * admits it. There is no fallback panel here — unlike a share link, source is already on screen
 * and selectable.
 */
export function CopyButton({ text, label }: Props) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (status === 'idle') return;
    const t = setTimeout(() => {
      setStatus('idle');
    }, 1800);
    return () => {
      clearTimeout(t);
    };
  }, [status]);
  const onClick = () => {
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      setStatus('failed');
      return;
    }
    clipboard.writeText(text).then(
      () => {
        setStatus('copied');
      },
      () => {
        setStatus('failed');
      },
    );
  };
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-label={`Copy ${label}`}
        className="text-ink-muted hover:bg-surface-alt hover:text-ink flex items-center gap-1.5 rounded-[3px] px-2 py-1 text-[13px] font-semibold transition-colors"
      >
        <svg
          viewBox="0 0 24 24"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V5a2 2 0 0 1 2-2h10" />
        </svg>
        {status === 'copied' ? 'Copied' : status === 'failed' ? 'Press ⌘C' : 'Copy'}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {status === 'copied' ? `${label} copied` : status === 'failed' ? 'Copying was blocked' : ''}
      </span>
    </>
  );
}
