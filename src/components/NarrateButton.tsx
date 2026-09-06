import { useNarration } from '@/hooks/useNarration';

/**
 * The pages that offer narration. One, for now: the mode is being tried on a single page before
 * it is offered on all 299. Adding a page is adding its id here.
 */
export const NARRATED = new Set(['bubble-sort']);

export function narrationOffered(algorithmId: string): boolean {
  return NARRATED.has(algorithmId);
}

/**
 * Starts and stops the narrated walk. Hidden rather than disabled where the browser has no
 * speech synthesis: a control that can never do anything is worse than no control.
 */
export function NarrateButton() {
  const { speaking, supported, start, stop } = useNarration();
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={speaking ? stop : start}
      aria-pressed={speaking}
      className="btn gap-1.5 px-2.5 py-1.5 text-[12px]"
      title={
        speaking
          ? 'Stop the narration'
          : 'Read each step aloud, moving on when the sentence ends rather than on the clock'
      }
    >
      <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
        {speaking ? (
          <path d="M3 3h10v10H3z" />
        ) : (
          <path d="M8 2v12l-4-3H2V5h2zM11.5 5.2a4 4 0 010 5.6l-1-1a2.6 2.6 0 000-3.6zM13.2 3.3a6.4 6.4 0 010 9.4l-1-1a5 5 0 000-7.4z" />
        )}
      </svg>
      {speaking ? 'Stop' : 'Narrate'}
    </button>
  );
}
