import { useEffect, useState } from 'react';
import { encodeShare, sameJson } from '@/engine/share';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { useSessionStore } from '@/store/sessionStore';

/** Builds the link for the current algorithm, seed, hand-edited input, and step. */
export function shareLink(
  base: string,
  seed: number,
  input: unknown,
  seeded: boolean,
  step: number,
): string {
  const url = new URL(base);
  url.search = encodeShare({ seed, input: seeded ? undefined : input, step });
  return url.toString();
}

export function ShareButton() {
  const algorithm = useSessionStore((s) => s.algorithm);
  const seed = useSessionStore((s) => s.seed);
  const input = useSessionStore((s) => s.input);
  const controller = usePlaybackController();
  const { cursor } = usePlaybackState();
  const [status, setStatus] = useState<'idle' | 'copied' | 'shown'>('idle');
  const [link, setLink] = useState('');
  useEffect(() => {
    if (status !== 'copied') return;
    const t = setTimeout(() => {
      setStatus('idle');
    }, 1800);
    return () => {
      clearTimeout(t);
    };
  }, [status]);
  if (!algorithm) return null;
  const build = () =>
    shareLink(
      window.location.href,
      seed,
      input,
      sameJson(input, algorithm.generateInput(seed)),
      controller.getState().cursor,
    );
  const onClick = () => {
    const url = build();
    setLink(url);
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      clipboard.writeText(url).then(
        () => {
          setStatus('copied');
        },
        () => {
          setStatus('shown');
        },
      );
    } else setStatus('shown');
  };
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="btn"
        onClick={onClick}
        aria-label={`Copy a link to step ${cursor}`}
        title="Copy a link to this step"
      >
        <svg
          viewBox="0 0 16 16"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M6.5 9.5l3-3M7 4.5l1.5-1.5a2.5 2.5 0 0 1 3.5 3.5L10.5 8M9 11.5l-1.5 1.5a2.5 2.5 0 0 1-3.5-3.5L5.5 8" />
        </svg>
        {status === 'copied' ? 'Copied' : 'Share'}
      </button>
      {status === 'shown' && (
        <input
          readOnly
          aria-label="Share link"
          value={link}
          onFocus={(e) => {
            e.target.select();
          }}
          className="field w-56 px-2 py-1 font-mono text-[11px]"
        />
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {status === 'copied' ? 'Link copied' : ''}
      </span>
    </div>
  );
}
