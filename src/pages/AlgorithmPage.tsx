import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AlgorithmFacts } from '@/components/AlgorithmFacts';
import { Canvas } from '@/components/Canvas';
import { CanvasLegend } from '@/components/CanvasLegend';
import { CoachMark } from '@/components/CoachMarks';
import { CodePanel } from '@/components/CodePanel';
import { CopyButton } from '@/components/CopyButton';
import { CurriculumNav } from '@/components/CurriculumNav';
import { InputPanel } from '@/components/InputPanel';
import { PlaybackControls } from '@/components/PlaybackControls';
import { QuizPanel } from '@/components/QuizPanel';
import { Scrubber } from '@/components/Scrubber';
import { ShareButton } from '@/components/ShareButton';
import { ShortcutsHelp } from '@/components/ShortcutsHelp';
import { SpeedSlider } from '@/components/SpeedSlider';
import { StepNarration } from '@/components/StepNarration';

// The markdown stack is only needed once the Explainer tab is opened.
const LearnPanel = lazy(() => import('@/components/LearnPanel'));
import { positionInStage } from '@/engine/curriculum';
import { recordQuizScore } from '@/engine/progress';
import { CATEGORY_LABELS } from '@/engine/registry';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { useProgressRecorder } from '@/hooks/useProgress';
import { useQuiz } from '@/hooks/useQuiz';
import { useShareUrl } from '@/hooks/useShareUrl';
import { useSessionStore } from '@/store/sessionStore';

const TABS = ['code', 'learn', 'input'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = { code: 'Code', learn: 'Explainer', input: 'Input' };

export function AlgorithmPage() {
  const { algorithmId = '' } = useParams();
  const algorithm = useSessionStore((s) => s.algorithm);
  const error = useSessionStore((s) => s.error);
  const controller = usePlaybackController();
  const { cursor, total, playing } = usePlaybackState();
  useKeyboardShortcuts();
  useDocumentTitle(algorithm ? `${algorithm.name} · AlgoGarden` : 'AlgoGarden');
  useShareUrl(algorithmId);
  const quiz = useQuiz();
  const [tab, setTab] = useState<Tab>('code');
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({
    code: null,
    learn: null,
    input: null,
  });

  // Hooks run for every render, including the loading one, so both of these sit above the early
  // return and no-op until the trace for this page has actually arrived.
  useProgressRecorder(algorithm?.id === algorithmId ? algorithmId : '', cursor, total);
  const { correct, total: answered } = quiz.score;
  useEffect(() => {
    if (answered === 0) return;
    recordQuizScore(algorithmId, correct, answered);
  }, [algorithmId, correct, answered]);

  if (algorithm?.id !== algorithmId) {
    return <div className="p-6 text-sm">{error ?? 'Loading…'}</div>;
  }
  const event = controller.currentEvent();
  const place = positionInStage(algorithm.id);

  return (
    // The pinned transport sits over the page on a phone, so the column ends above it rather
    // than under it — without the padding the last panel is unreachable behind the controls.
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto p-3 pb-28 lg:flex-row lg:overflow-hidden lg:p-4 lg:pb-4">
      {/*
        The drawing is what the page is for, so it gets the room: the header and the narration
        are bands around it rather than cards competing with it, and the reference panel beside
        it is one surface instead of four.
      */}
      <section className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0">
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-col gap-1">
            {/* Where the page sits, spelled out. The catalogue shows it too, but that is behind
                the Browse button now, so the page has to say it itself. */}
            <nav
              aria-label="Breadcrumb"
              className="text-ink-muted flex items-center gap-1.5 text-[11.5px]"
            >
              <Link to="/" className="hover:text-ink underline-offset-2 hover:underline">
                Topics
              </Link>
              <span aria-hidden="true">›</span>
              <Link
                to={`/${algorithm.category}`}
                className="hover:text-ink underline-offset-2 hover:underline"
              >
                {CATEGORY_LABELS[algorithm.category]}
              </Link>
            </nav>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] leading-tight font-bold tracking-tight">
                {algorithm.name}
              </h1>
              {place && (
                <Link
                  to={`/curriculum#${place.stage.id}`}
                  title={place.stage.title}
                  className="bg-sprout-soft text-sprout-ink rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap"
                >
                  Stage {place.number} · {place.index} of {place.size}
                </Link>
              )}
              {/* The headline figure, where the title is. The full grid is in the Explainer
                  tab; what belongs beside the name is what the page costs at its worst. */}
              <span className="text-ink-muted font-mono text-[11.5px] whitespace-nowrap">
                {algorithm.complexity.time.worst} time · {algorithm.complexity.space} space
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* The keys work whether or not the panel behind "?" has ever been opened, so the
                sentence that announces them is always here rather than inside it. */}
            <p className="sr-only">
              Keyboard shortcuts: space plays or pauses, left and right arrows step, Home and End
              jump to the start or the end, and R generates a new random input.
            </p>
            <button
              type="button"
              className={quiz.enabled ? 'btn btn-primary' : 'btn'}
              aria-pressed={quiz.enabled}
              onClick={quiz.toggle}
              title="Pause before key steps and predict what happens"
            >
              Quiz
            </button>
            <ShareButton />
            <ShortcutsHelp />
          </div>
        </header>

        <div className="card relative flex min-h-[320px] flex-1 flex-col overflow-hidden lg:min-h-0">
          <div className="min-h-0 flex-1">
            <Canvas />
          </div>
          <CanvasLegend />
        </div>

        <div className="relative shrink-0">
          <CoachMark step={2} place="below" />
          <StepNarration
            event={event}
            message={controller.currentMessage()}
            cursor={cursor}
            total={total}
            playing={playing}
          />
        </div>

        {error && (
          <div className="shrink-0 px-1 text-xs" style={{ color: 'var(--color-state-error)' }}>
            {error}{' '}
            {/* The canvas keeps the last trace that ran rather than emptying on a typo, which
                would cost you your place. Say so: without this the drawing, the step counter and
                the transport all belong to an input that is no longer in the box, and nothing on
                screen admits it. */}
            <span className="text-ink-muted">
              Still showing the last input that ran, not the one above.
            </span>
          </div>
        )}
        <QuizPanel quiz={quiz} />
        {/*
          Pinned to the foot of the screen on a phone. Inside the card it sat wherever the canvas
          happened to end — halfway up on a short trace, off the bottom on a tall one — and the
          play button is the one control that has to be under a thumb at all times.
        */}
        <footer className="border-border bg-surface-raised card fixed inset-x-0 bottom-0 z-20 flex shrink-0 flex-wrap items-center gap-3 rounded-none border-x-0 border-b-0 px-3 py-2 lg:static lg:z-auto lg:rounded-xl lg:border">
          <CoachMark step={1} place="above" />
          <PlaybackControls />
          <Scrubber />
          <SpeedSlider />
        </footer>
      </section>

      {/* One panel, three tabs, and the curriculum at its foot — where four stacked cards were. */}
      <div
        className="flex w-full shrink-0 flex-col lg:min-h-0 lg:w-[320px]"
        data-testid="reference-panel"
      >
        <div className="card flex min-h-[260px] flex-1 flex-col overflow-hidden lg:min-h-0">
          <div className="border-border flex items-center gap-1 border-b px-1.5">
            <div
              role="tablist"
              aria-label="Code, explainer or input"
              className="flex min-w-0 flex-1"
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                // Without this the window handler would also step the playback cursor.
                e.stopPropagation();
                const step = e.key === 'ArrowRight' ? 1 : TABS.length - 1;
                const next = TABS[(TABS.indexOf(tab) + step) % TABS.length] ?? 'code';
                setTab(next);
                tabRefs.current[next]?.focus();
              }}
            >
              {TABS.map((t) => (
                <button
                  key={t}
                  ref={(el) => {
                    tabRefs.current[t] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${t}`}
                  aria-selected={tab === t}
                  aria-controls={tab === t ? `panel-${t}` : undefined}
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => {
                    setTab(t);
                  }}
                  className={
                    '-mb-px border-b-2 px-3 py-2.5 text-[12px] font-semibold transition-colors ' +
                    (tab === t
                      ? 'border-accent text-ink'
                      : 'text-ink-muted hover:text-ink border-transparent')
                  }
                >
                  {TAB_LABELS[t]}
                </button>
              ))}
            </div>
            {tab === 'code' && (
              <CopyButton text={algorithm.source.ts} label={`the ${algorithm.name} source`} />
            )}
          </div>
          <div
            role="tabpanel"
            id={`panel-${tab}`}
            aria-labelledby={`tab-${tab}`}
            className="scroll-thin min-h-0 flex-1 overflow-y-auto"
          >
            {tab === 'code' && (
              <CodePanel source={algorithm.source.ts} activeLine={event?.line ?? null} />
            )}
            {tab === 'learn' && (
              <>
                <AlgorithmFacts algorithm={algorithm} />
                <Suspense fallback={<div className="text-ink-muted p-4 text-sm">Loading…</div>}>
                  <LearnPanel key={algorithm.id} algorithmId={algorithm.id} />
                </Suspense>
              </>
            )}
            {tab === 'input' && <InputPanel schema={algorithm.inputSchema} />}
          </div>
          <div className="border-border shrink-0 border-t p-2.5">
            <CurriculumNav algorithmId={algorithm.id} />
          </div>
        </div>
      </div>
    </div>
  );
}
