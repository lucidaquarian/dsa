import { Link } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { CURRICULUM, type Stage } from '@/engine/curriculum';
import { countWatched, quizTotals, stepsWatched, type Progress } from '@/engine/progress';

/** One figure and its label, for the row of three at the top of a finished stage. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="panel-title">{label}</span>
      <span className="text-[17px] font-bold tracking-[-0.01em] tabular-nums">{value}</span>
    </div>
  );
}

/** The stage that follows this one, and the page to open first inside it. */
function upNext(stage: Stage): { stage: Stage; firstId: string } | undefined {
  const next = CURRICULUM[CURRICULUM.indexOf(stage) + 1];
  const firstId = next?.algorithms[0];
  return next && firstId !== undefined ? { stage: next, firstId } : undefined;
}

/**
 * What a stage looks like once every page in it has been watched through.
 *
 * The three figures are the whole reason to mark the moment: how much was watched, how the quiz
 * on it went, and how many steps that came to. None of them is invented for the occasion — they
 * are the same records the sidebar ticks are read from.
 */
export function StageComplete({
  stage,
  number,
  progress,
}: {
  stage: Stage;
  number: number;
  progress: Progress;
}) {
  const quiz = quizTotals(progress, stage.algorithms);
  const steps = stepsWatched(progress, stage.algorithms);
  return (
    <div className="flex flex-col gap-4" data-testid="stage-complete">
      <div className="flex flex-col gap-1">
        <span className="text-sprout-ink flex items-center gap-1.5 text-[11px] font-bold tracking-[0.1em] uppercase">
          <span className="bg-sprout h-1.5 w-1.5 rounded-full" aria-hidden="true" />
          Stage {number} complete
        </span>
      </div>
      <div className="border-border grid grid-cols-3 gap-2 border-y py-3">
        <Figure
          label="Algorithms"
          value={`${String(stage.algorithms.length)} / ${String(stage.algorithms.length)}`}
        />
        {/* Only where a quiz was actually taken. "0 / 0" is not a score. */}
        {quiz.total > 0 ? (
          <Figure label="Quiz score" value={`${String(quiz.correct)} / ${String(quiz.total)}`} />
        ) : (
          <Figure label="Quiz score" value="—" />
        )}
        <Figure label="Steps watched" value={steps.toLocaleString('en-GB')} />
      </div>
    </div>
  );
}

/**
 * Where to go when a stage is finished. Placed under the list rather than above it: the order
 * anyone reads is the pages, then their ticks, then what comes after — and a "start the next
 * one" button above the list you have just finished is asking you to leave before you have
 * looked at what you did.
 */
export function StageNext({ stage }: { stage: Stage }) {
  const next = upNext(stage);
  if (!next) return null;
  const first = registry.byId(next.firstId);
  return (
    <div className="bg-surface-alt flex flex-col gap-2 rounded-xl p-3" data-testid="stage-next">
      <span className="panel-title">Up next</span>
      <span className="text-[14px] font-semibold">{next.stage.title}</span>
      <Link to={`/${first?.category ?? ''}/${next.firstId}`} className="btn btn-primary w-fit">
        Next: {first?.name ?? 'the next page'} →
      </Link>
    </div>
  );
}

/** The "2 / 6" a stage carries once it has been started but not finished. */
export function StageCount({ stage, progress }: { stage: Stage; progress: Progress }) {
  const done = countWatched(progress, stage.algorithms);
  if (done === 0) return null;
  return (
    <span
      className="text-sprout-ink text-[11px] font-semibold tabular-nums"
      data-testid="stage-count"
    >
      {done} / {stage.algorithms.length}
    </span>
  );
}
