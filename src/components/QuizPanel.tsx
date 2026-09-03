import type { QuizState } from '@/hooks/useQuiz';

/** The question card shown above the playback controls while quiz mode holds the cursor. */
export function QuizPanel({ quiz }: { quiz: QuizState }) {
  if (!quiz.enabled) return null;
  const { pending, answered, score } = quiz;
  return (
    <div
      className="border-border bg-accent-soft/40 flex flex-col gap-2 border-t px-4 py-3"
      data-testid="quiz-panel"
      aria-live="polite"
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
              const tone = answered
                ? isAnswer
                  ? 'border-state-found bg-state-found text-white'
                  : picked
                    ? 'border-state-error bg-state-error text-white'
                    : 'btn'
                : 'btn';
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={answered !== null}
                  onClick={() => {
                    quiz.answer(c.id);
                  }}
                  className={
                    tone === 'btn'
                      ? 'btn px-3 py-1.5 text-[13px]'
                      : `inline-flex items-center rounded-lg border px-3 py-1.5 text-[13px] font-medium ${tone}`
                  }
                  data-correct={answered && isAnswer ? 'true' : undefined}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          {answered && (
            <div
              className="flex flex-wrap items-center gap-3 text-[13px]"
              data-testid="quiz-feedback"
            >
              <span className="font-semibold">{answered.correct ? 'Correct.' : 'Not quite.'}</span>
              <span className="text-ink-muted">{pending.explanation}</span>
              <button type="button" className="btn btn-primary" onClick={quiz.continueAfter}>
                Continue
              </button>
            </div>
          )}
          {!answered && (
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
              ? 'This trace has no questions to ask.'
              : 'No more questions ahead. Restart to try again.'}
        </p>
      )}
    </div>
  );
}
