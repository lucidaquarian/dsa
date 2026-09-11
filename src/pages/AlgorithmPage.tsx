import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Canvas } from '@/components/Canvas';
import { CanvasLegend } from '@/components/CanvasLegend';
import { CoachMark } from '@/components/CoachMarks';
import { CodePanel } from '@/components/CodePanel';
import { CopyButton } from '@/components/CopyButton';
import { CurriculumNav } from '@/components/CurriculumNav';
import { ExplanationPanel } from '@/components/ExplanationPanel';
import { InputPanel } from '@/components/InputPanel';
import { PlaybackControls } from '@/components/PlaybackControls';
import { QuizPanel } from '@/components/QuizPanel';
import { Scrubber } from '@/components/Scrubber';
import { ShareButton } from '@/components/ShareButton';
import { ShortcutsHelp } from '@/components/ShortcutsHelp';
import { SpeedSlider } from '@/components/SpeedSlider';

// The markdown stack is only needed once the Learn tab is opened.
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

type Tab = 'code' | 'learn';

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
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ code: null, learn: null });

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
    // than under it — without the padding the last card is unreachable behind the controls.
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto p-3 pb-28 lg:flex-row lg:overflow-hidden lg:p-4 lg:pb-4">
      <section className="card relative flex min-h-[420px] flex-1 flex-col overflow-hidden lg:min-h-0">
        <header className="border-border flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b px-4 py-3">
          <div className="flex min-w-0 flex-col gap-1">
            {/* Where the page sits, spelled out. The sidebar shows it too, but it is a scroll
                away on a long topic and gone entirely once the drawer closes on a phone. */}
            <nav
              aria-label="Breadcrumb"
              className="text-ink-muted flex items-center gap-1.5 text-[11.5px]"
            >
              <Link to="/" className="tap hover:text-ink underline-offset-2 hover:underline">
                Topics
              </Link>
              <span aria-hidden="true">›</span>
              <Link
                to={`/${algorithm.category}`}
                className="tap hover:text-ink underline-offset-2 hover:underline"
              >
                {CATEGORY_LABELS[algorithm.category]}
              </Link>
            </nav>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[19px] leading-tight font-bold tracking-tight">
                {algorithm.name}
              </h1>
              {place && (
                <Link
                  to={`/curriculum#${place.stage.id}`}
                  title={place.stage.title}
                  className="bg-sprout-soft text-sprout-ink tap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap"
                >
                  Stage {place.number} · {place.index} of {place.size}
                </Link>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* The keys work whether or not the panel behind "?" has ever been opened, so the
                sentence that announces them is always here rather than inside it. */}
            <p className="sr-only">
              Keyboard shortcuts: space plays or pauses, left and right arrows step, Home and End
              jump to the start or the end, and R generates a new random input.
            </p>
            {/* Only where there is something to ask. Two thirds of the catalogue generated no
                question at all, and the button was unconditional, so on those pages it turned on
                a panel that read "Score 0 / 0" and never asked anything — a control that does
                nothing is worse than no control. `btn-on` rather than `btn-primary` for the same
                reason the race chips and the editor toggles are: it is a toggle, and Next is the
                page's one real action. */}
            {quiz.questionCount > 0 && (
              <button
                type="button"
                className={quiz.enabled ? 'btn btn-on' : 'btn'}
                aria-pressed={quiz.enabled}
                onClick={quiz.toggle}
                title="Pause before key steps and predict what happens"
              >
                Quiz
              </button>
            )}
            <ShareButton />
            <ShortcutsHelp />
          </div>
        </header>
        <div className="min-h-0 flex-1">
          <Canvas />
        </div>
        <CanvasLegend />
        {error && (
          <div className="px-4 py-1 text-xs" style={{ color: 'var(--color-state-error)' }}>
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
        <footer className="border-border bg-surface-raised fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center gap-3 border-t px-3 py-2 lg:bg-surface-alt/60 lg:static lg:z-auto">
          <CoachMark step={1} place="above" />
          <PlaybackControls />
          <Scrubber />
          <SpeedSlider />
        </footer>
      </section>
      <div className="flex w-full shrink-0 flex-col gap-3 lg:min-h-0 lg:w-[380px]">
        {/* On a phone the narration reads directly under the drawing it describes, and the code
            goes below it; on the desktop rail the code is back on top, where the mock has it. */}
        <div className="card order-2 flex min-h-[220px] flex-1 flex-col overflow-hidden lg:order-1 lg:min-h-0">
          <div className="border-border flex items-center justify-between gap-2 border-b px-2.5 py-2">
            <div
              role="tablist"
              aria-label="Code or learn"
              className="bg-surface-alt flex gap-1 rounded-lg p-[3px]"
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                // Without this the window handler would also step the playback cursor.
                e.stopPropagation();
                const next = tab === 'code' ? 'learn' : 'code';
                setTab(next);
                tabRefs.current[next]?.focus();
              }}
            >
              {(['code', 'learn'] as const).map((t) => (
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
                    'rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ' +
                    (tab === t
                      ? 'bg-surface-raised text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink')
                  }
                >
                  {t === 'code' ? 'Code' : 'Learn'}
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
            className="min-h-0 flex-1"
          >
            {tab === 'code' ? (
              <CodePanel source={algorithm.source.ts} activeLine={event?.line ?? null} />
            ) : (
              <Suspense fallback={<div className="text-ink-muted p-4 text-sm">Loading…</div>}>
                <LearnPanel key={algorithm.id} algorithmId={algorithm.id} />
              </Suspense>
            )}
          </div>
        </div>
        <div className="card relative order-1 shrink-0 lg:order-2">
          <CoachMark step={2} place="below" />
          <ExplanationPanel
            algorithm={algorithm}
            event={event}
            message={controller.currentMessage()}
            cursor={cursor}
            total={total}
            playing={playing}
          />
        </div>
        <div className="card order-3 shrink-0">
          <InputPanel schema={algorithm.inputSchema} />
        </div>
        <div className="order-4">
          <CurriculumNav algorithmId={algorithm.id} />
        </div>
      </div>
    </div>
  );
}
