import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import {
  CURRICULUM,
  LEVEL_BLURBS,
  LEVEL_LABELS,
  LEVELS,
  curriculumOrder,
  type Stage,
} from '@/engine/curriculum';
import { StageComplete, StageCount, StageNext } from '@/components/StageProgress';
import { countWatched, isWatched, type Progress } from '@/engine/progress';
import { CATEGORY_LABELS } from '@/engine/registry';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useProgress } from '@/hooks/useProgress';

function StageCard({
  stage,
  number,
  progress,
}: {
  stage: Stage;
  number: number;
  progress: Progress;
}) {
  const algorithms = stage.algorithms.map((id) => registry.byId(id)).filter((a) => a !== undefined);
  const complete = countWatched(progress, stage.algorithms) === stage.algorithms.length;
  const after = stage.prerequisites
    .map((id) => CURRICULUM.find((s) => s.id === id)?.title)
    .filter((title) => title !== undefined);
  return (
    <div className="panel flex flex-col gap-3 p-4" id={stage.id} tabIndex={-1}>
      <div className="flex items-baseline gap-2.5">
        <span className="text-ink-muted font-mono text-[11px] tabular-nums">
          {String(number).padStart(2, '0')}
        </span>
        <h3 id={`h-${stage.id}`} className="text-[15px] font-semibold tracking-tight">
          {stage.title}
        </h3>
        <span className="ml-auto flex items-baseline gap-2">
          <StageCount stage={stage} progress={progress} />
          <span className="text-ink-muted text-[11px] tabular-nums">{algorithms.length} pages</span>
        </span>
      </div>
      {complete && <StageComplete stage={stage} number={number} progress={progress} />}
      <p className="text-ink-muted -mt-1.5 text-[13px] leading-relaxed">{stage.goal}</p>
      {after.length > 0 && (
        <p className="text-ink-muted flex flex-wrap items-center gap-1.5 text-[11px]">
          <span>Read first:</span>
          {after.map((title) => (
            <span key={title} className="bg-surface-alt rounded-full px-1.5 py-0.5">
              {title}
            </span>
          ))}
        </p>
      )}
      <ol className="flex flex-col gap-px">
        {algorithms.map((a, i) => (
          <li key={a.id}>
            <Link
              to={`/${a.category}/${a.id}`}
              className="hover:bg-surface-alt flex items-baseline gap-2 rounded-[3px] px-2 py-1.5 transition-colors"
            >
              <span className="text-ink-muted w-4 shrink-0 text-right font-mono text-[11px] tabular-nums">
                {i + 1}
              </span>
              <span className="text-[13px] leading-snug">{a.name}</span>
              {isWatched(progress, a.id) && (
                <>
                  <span
                    className="text-sprout shrink-0 text-[11px] font-bold"
                    data-testid="watched-tick"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span className="sr-only">(watched)</span>
                </>
              )}
              <span className="text-ink-muted ml-auto shrink-0 text-[11px]">
                {CATEGORY_LABELS[a.category]}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {complete && <StageNext stage={stage} />}
    </div>
  );
}

export function CurriculumPage() {
  useDocumentTitle('Curriculum · AlgoGarden');
  const progress = useProgress();
  const { hash } = useLocation();
  // The router leaves fragments alone, so the stage link from an algorithm page has to scroll itself.
  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  }, [hash]);
  const order = curriculumOrder();
  const first = registry.byId(order[0] ?? '');
  const numbers = new Map(CURRICULUM.map((stage, i) => [stage.id, i + 1]));
  return (
    <div className="scroll-thin flex h-full flex-col gap-8 overflow-y-auto p-6 lg:p-10">
      <div className="max-w-2xl">
        <h1 className="text-[24px] font-semibold tracking-tight">Curriculum</h1>
        <p className="text-ink-muted mt-2 text-[15px] leading-relaxed">
          All {order.length} pages in the order they build on each other, from the first sort to
          linear-time pattern matching. Each stage names the stages to read first, and every page
          stands on its own if you would rather jump straight in.
        </p>
        {first && (
          <Link
            to={`/${first.category}/${first.id}`}
            className="btn btn-primary mt-4 px-3 py-2 text-[13px]"
          >
            Start with {first.name}
          </Link>
        )}
      </div>
      {LEVELS.map((level) => {
        const stages = CURRICULUM.filter((stage) => stage.level === level);
        if (stages.length === 0) return null;
        return (
          <section key={level} aria-labelledby={`level-${level}`}>
            <div className="mb-3 flex items-baseline gap-3">
              <h2 id={`level-${level}`} className="text-[15px] font-semibold tracking-tight">
                {LEVEL_LABELS[level]}
              </h2>
              <span className="text-ink-muted text-[13px]">{LEVEL_BLURBS[level]}</span>
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {stages.map((stage) => (
                <StageCard
                  key={stage.id}
                  stage={stage}
                  number={numbers.get(stage.id) ?? 0}
                  progress={progress}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
