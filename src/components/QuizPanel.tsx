import { useEffect, useRef } from 'react';
import type { QuizState } from '@/hooks/useQuiz';

const LETTERS = 'ABCDEFGH';

/** One dash per question: how each went, and which one is in hand. */
function Dashes({ outcomes, current }: { outcomes: QuizState['outcomes']; current: number }) {
  if (outcomes.length === 0) return null;
  const colorFor = (outcome: (typeof outcomes)[number], here: boolean): string => {
    if (outcome === 'correct') return 'var(--color-state-found)';
    if (outcome === 'wrong') return 'var(--color-state-error)';
    return here ? 'var(--color-accent)' : 'var(--color-border-strong)';
  };
  return (
    <div className="flex gap-1" aria-hidden="true">
      {outcomes.map((outcome, i) => (
        <span
          key={i}
          className="h-1 flex-1 rounded-full"
          style={{ background: colorFor(outcome, i + 1 === current) }}
          data-outcome={outcome ?? (i + 1 === current ? 'current' : 'ahead')}
        />
      ))}
    </div>
  );
}

/**
 * How the quiz is going: the title, the score, and one dash per question.
 *
 * Split from the question itself because the two have different lifetimes. The question comes and
 * goes with the cursor; this is the state of the whole run and stays up for as long as quiz mode
 * is on — including before the first question, where it used to be the only thing in the panel
 * and now sits above a sentence instead of replacing it.
 */
export function QuizStatus({ quiz }: { quiz: QuizState }) {
  const { pending, answered, score, outcomes, index } = quiz;
  if (!quiz.enabled) return null;
  return (
    <div
      className="border-border bg-surface-alt/50 flex flex-col gap-2 border-b px-4 py-2.5"
      data-testid="quiz-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="panel-title text-sprout-ink">Predict the next step</span>
        <span className="text-ink-muted text-[13px] tabular-nums" data-testid="quiz-score">
          {quiz.questionCount > 0 && `${String(index)} of ${String(quiz.questionCount)}, `}
          Score {score.correct} / {score.total}
        </span>
      </div>
      <Dashes outcomes={outcomes} current={index} />
      {pending === null && answered === null && (
        <p className="text-ink-muted text-[13px]">
          {quiz.upcoming
            ? `Play or step forward; playback pauses at step ${String(quiz.upcoming.pauseAt)} for the next question.`
            : quiz.questionCount === 0
              ? 'This trace has no questions to ask. Traces that combine several panels, and those whose next move is always announced before it happens, are left out.'
              : 'No more questions ahead. Restart to try again.'}
        </p>
      )}
    </div>
  );
}

/**
 * The question, while playback is held at it.
 *
 * The choices are full-width rows rather than a wrapped run of buttons: four options of
 * different lengths in a flex row wrap into a ragged block where the shortest answer is the
 * easiest to hit, and being easy to hit is not something an option should get for free.
 *
 * This is one of the three things that can hold the step band, and it outranks the sentence while
 * it is up: the question is about the step that has not run, the sentence about the one that has,
 * and printing both is how a reader answers a question by reading the page.
 */
export function QuizQuestion({ quiz }: { quiz: QuizState }) {
  const { pending, answered, index } = quiz;
  const continueRef = useRef<HTMLButtonElement | null>(null);
  // Answering disables the choices, which would drop focus; move it to the way forward.
  useEffect(() => {
    if (answered) continueRef.current?.focus();
  }, [answered]);
  if (!quiz.enabled || pending === null) return null;
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5" data-testid="quiz-question">
      <p className="text-[15px] leading-snug font-bold tracking-[-0.01em] text-pretty">
        {pending.prompt}
      </p>
      <div className="flex flex-col gap-2" role="group" aria-label="Choices">
        {pending.choices.map((c, i) => {
          const picked = answered?.choice === c.id;
          const isAnswer = c.id === pending.answer;
          // Tinted rather than filled: white on the state colours fails contrast in dark mode.
          const marked = answered !== null && (isAnswer || picked);
          const color = isAnswer ? 'var(--color-state-found)' : 'var(--color-state-error)';
          return (
            <button
              key={c.id}
              type="button"
              disabled={answered !== null}
              onClick={() => {
                quiz.answer(c.id);
              }}
              className="border-border bg-surface-raised hover:border-border-strong flex items-center gap-3 rounded-[4px] border px-3.5 py-2.5 text-left text-[15px] transition-colors disabled:opacity-100"
              style={
                marked
                  ? {
                      borderColor: color,
                      // Ink, not the state colour: coloured text on its own tint is under 4.5:1.
                      color: 'var(--color-ink)',
                      background: `color-mix(in oklab, ${color} 14%, transparent)`,
                      fontWeight: 600,
                    }
                  : undefined
              }
              data-correct={answered && isAnswer ? 'true' : undefined}
              data-picked={picked ? 'true' : undefined}
            >
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-bold"
                style={
                  marked
                    ? { borderColor: color, color: 'var(--color-ink)' }
                    : { borderColor: 'var(--color-border-strong)' }
                }
                aria-hidden="true"
              >
                {marked ? (isAnswer ? '✓' : '✗') : LETTERS[i]}
              </span>
              <span className="min-w-0 flex-1">{c.label}</span>
            </button>
          );
        })}
      </div>
      {answered ? (
        <div
          className="flex flex-col gap-2.5 rounded-[4px] px-3.5 py-3 text-[13px] leading-normal"
          style={{
            background: `color-mix(in oklab, ${
              answered.correct ? 'var(--color-state-found)' : 'var(--color-state-error)'
            } 10%, transparent)`,
          }}
          data-testid="quiz-feedback"
          aria-live="polite"
        >
          <p>
            <span className="font-bold">{answered.correct ? 'Correct.' : 'Not quite.'}</span>{' '}
            <span className="text-ink-muted">{pending.explanation}</span>
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-ink-muted text-[13px] tabular-nums">
              It happens at step {pending.revealTo}.
            </span>
            <button
              type="button"
              ref={continueRef}
              className="btn btn-primary"
              onClick={quiz.continueAfter}
            >
              {/* Not bare "Finish": the transport beside it already has a Finish button,
                      and two controls with one name is a coin toss for anyone driving by voice
                      or by screen reader. */}
              {index >= quiz.questionCount ? 'Finish quiz' : 'Next question'}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <button type="button" className="btn" onClick={quiz.skip}>
            Skip
          </button>
        </div>
      )}
    </div>
  );
}
