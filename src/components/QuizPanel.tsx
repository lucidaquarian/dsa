import { useEffect, useRef } from 'react';
import type { QuizState } from '@/hooks/useQuiz';

/** The question card shown above the playback controls while quiz mode holds the cursor. */
export function QuizPanel({ quiz }: { quiz: QuizState }) {
  const { pending, answered, score } = quiz;
  const continueRef = useRef<HTMLButtonElement | null>(null);
  // Answering disables the choices, which would drop focus; move it to the way forward.
  useEffect(() => {
    if (answered) continueRef.current?.focus();
  }, [answered]);
  if (!quiz.enabled) return null;
  return (
    <div
      className="border-border bg-accent-soft/40 flex flex-col gap-2 border-t px-4 py-3"
      data-testid="quiz-panel"
    >
      <div className="flex items-center justify-between text-xs">
        <span className="panel-title">Predict the next step</span>
        <span className="text-ink-muted tabular-nums" data-testid="quiz-score">
          Score {score.correct} / {score.total}
          {quiz.questionCount > 0 && ` · ${quiz.questionCount} questions`}
        </span>
      </div>
      {pending ? (
        <>
          <p className="text-[13.5px] font-medium">{pending.prompt}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Choices">
            {pending.choices.map((c) => {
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
                  className="btn px-3 py-1.5 text-[13px] disabled:opacity-100"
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
                  {answered && isAnswer ? `✓ ${c.label}` : marked ? `✗ ${c.label}` : c.label}
                </button>
              );
            })}
          </div>
          {answered ? (
            <div
              className="flex flex-wrap items-center gap-3 text-[13px]"
              data-testid="quiz-feedback"
              aria-live="polite"
            >
              <span className="font-semibold">{answered.correct ? 'Correct.' : 'Not quite.'}</span>
              <span className="text-ink-muted">{pending.explanation}</span>
              <button
                type="button"
                ref={continueRef}
                className="btn btn-primary"
                onClick={quiz.continueAfter}
              >
                Continue
              </button>
            </div>
          ) : (
            <div>
              <button type="button" className="btn" onClick={quiz.skip}>
                Skip
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-ink-muted text-[13px]">
          {quiz.upcoming
            ? `Play or step forward; playback pauses at step ${quiz.upcoming.pauseAt} for the next question.`
            : quiz.questionCount === 0
              ? 'This trace has no questions to ask. Traces that combine several panels, and those whose next move is always announced before it happens, are left out.'
              : 'No more questions ahead. Restart to try again.'}
        </p>
      )}
    </div>
  );
}
