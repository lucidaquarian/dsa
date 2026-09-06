import { useNarration } from '@/hooks/useNarration';
import { useVoices } from '@/hooks/useVoices';

/**
 * The pages that offer narration. One, for now: the mode is being tried on a single page before
 * it is offered on all 299. Adding a page is adding its id here.
 */
export const NARRATED = new Set(['bubble-sort']);

export function narrationOffered(algorithmId: string): boolean {
  return NARRATED.has(algorithmId);
}

const ICON = {
  speak:
    'M8 2v12l-4-3H2V5h2zM11.5 5.2a4 4 0 010 5.6l-1-1a2.6 2.6 0 000-3.6zM13.2 3.3a6.4 6.4 0 010 9.4l-1-1a5 5 0 000-7.4z',
  stop: 'M3 3h10v10H3z',
};

/**
 * Starts and stops the narrated walk, with the voice picker beside it. Hidden rather than
 * disabled where the browser has no speech synthesis: a control that can never do anything is
 * worse than no control.
 */
export function NarrateButton() {
  const { state, supported, start, stop } = useNarration();
  const { voices, chosen, choose } = useVoices();
  if (!supported) return null;
  const speaking = state === 'speaking';
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={speaking ? stop : start}
        aria-pressed={speaking}
        className="btn gap-1.5 px-2.5 py-1.5 text-[12px]"
        title={
          speaking
            ? 'Stop the narration'
            : state === 'paused'
              ? 'Carry on reading from where the animation interrupted'
              : 'Read each step aloud, moving on when the sentence ends rather than on the clock'
        }
      >
        <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
          <path d={speaking ? ICON.stop : ICON.speak} />
        </svg>
        {speaking ? 'Stop' : state === 'paused' ? 'Resume' : 'Narrate'}
      </button>
      {voices.length > 1 && (
        <>
          <label htmlFor="narrate-voice" className="sr-only">
            Narration voice
          </label>
          <select
            id="narrate-voice"
            value={chosen ?? ''}
            onChange={(e) => {
              choose(e.target.value === '' ? null : e.target.value);
            }}
            className="border-border bg-surface-raised text-ink-muted max-w-[9rem] rounded-md border px-1.5 py-1 text-[11px]"
            title="Which installed voice reads the narration"
          >
            {/* The automatic pick is first and is what most people should leave it on; the rest
                are listed best-ranked first so the good ones are not buried. */}
            <option value="">Best voice</option>
            {voices.map((voice) => (
              <option key={voice.name} value={voice.name}>
                {voice.name}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  );
}
