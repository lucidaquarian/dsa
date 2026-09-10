import { useEffect, useRef } from 'react';
import { useCoachMarks } from '@/hooks/useCoachMarks';

/** The two things worth saying once, and nothing else. */
const MARKS: readonly { title: string; body: string }[] = [
  {
    title: 'Press play, or tap Space',
    body: 'Arrow keys step one move at a time. Drag the scrubber to go anywhere in the trace.',
  },
  {
    title: 'Read along as it runs',
    body: 'Every step is explained in plain words, with the line of code that caused it. Switch to Code to see the line highlighted.',
  },
];

interface Props {
  /** Which callout this slot shows, 1-based. */
  step: number;
  /** Where the callout sits against its anchor. */
  place: 'above' | 'below';
}

/**
 * One of two callouts shown on a first visit, positioned against whatever it is placed inside.
 *
 * Two, not a tour. The page has a transport, a scrubber, a speed control, two tabs, a quiz, a
 * share button and an input panel, and a coach mark on each would be a wall to dismiss before
 * the thing anyone came for. These are the two that unlock the rest: the button that starts it,
 * and the sentence that explains what you are watching.
 */
export function CoachMark({ step, place }: Props) {
  const { seen, step: current, advance, dismiss } = useCoachMarks();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const last = step >= MARKS.length;
  const mark = MARKS[step - 1];
  const showing = !seen && current === step;
  // Focus follows the callout so the keyboard reaches its buttons without a hunt through the
  // page, and so a screen reader announces it rather than leaving it as decoration.
  useEffect(() => {
    if (showing) buttonRef.current?.focus();
  }, [showing]);
  if (seen || !mark || current !== step) return null;
  return (
    <div
      className={
        'card absolute right-3 left-3 z-30 flex flex-col gap-1.5 p-3.5 shadow-lg sm:right-auto sm:w-80 ' +
        (place === 'above' ? 'bottom-full mb-2' : 'top-full mt-2')
      }
      role="dialog"
      aria-label={mark.title}
      data-testid={`coach-mark-${String(step)}`}
      // The arrows and Home/End inside belong to the callout, not to the playback.
      data-shortcuts="off"
    >
      <span className="text-accent-ink text-[10.5px] font-bold tracking-[0.1em] uppercase">
        {step} of {MARKS.length}
      </span>
      <p className="text-[14px] font-bold tracking-[-0.01em]">{mark.title}</p>
      <p className="text-ink-muted text-[12.5px] leading-snug">{mark.body}</p>
      <div className="mt-1 flex items-center justify-end gap-2">
        {/* Not bare "Skip": the quiz card has a Skip of its own, and both can be on screen at
            once on a first visit with quiz mode already switched on. */}
        {!last && (
          <button type="button" className="btn" onClick={dismiss}>
            Skip tips
          </button>
        )}
        <button
          ref={buttonRef}
          type="button"
          className="btn btn-primary"
          onClick={last ? dismiss : advance}
        >
          {last ? 'Got it' : 'Next'}
        </button>
      </div>
    </div>
  );
}
