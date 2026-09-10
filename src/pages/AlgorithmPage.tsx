import { useParams } from 'react-router';
import { Canvas } from '@/components/Canvas';
import { CodePanel } from '@/components/CodePanel';
import { ExplanationPanel } from '@/components/ExplanationPanel';
import { InputPanel } from '@/components/InputPanel';
import { PlaybackControls } from '@/components/PlaybackControls';
import { QuizPanel } from '@/components/QuizPanel';
import { Scrubber } from '@/components/Scrubber';
import { ShareButton } from '@/components/ShareButton';
import { SpeedSlider } from '@/components/SpeedSlider';
import { lazy, Suspense, useRef, useState } from 'react';

// The markdown stack is only needed once the Learn tab is opened.
const LearnPanel = lazy(() => import('@/components/LearnPanel'));
import { CATEGORY_LABELS } from '@/engine/registry';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { useQuiz } from '@/hooks/useQuiz';
import { useShareUrl } from '@/hooks/useShareUrl';
import { useSessionStore } from '@/store/sessionStore';

const KEYS: [string, string][] = [
  ['Space', 'play'],
  ['← →', 'step'],
  ['Home / End', 'jump'],
  ['R', 'random'],
];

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
  const [tab, setTab] = useState<'code' | 'learn'>('code');
  const tabRefs = useRef<Record<'code' | 'learn', HTMLButtonElement | null>>({
    code: null,
    learn: null,
  });

  if (algorithm?.id !== algorithmId) {
    return <div className="p-6 text-sm">{error ?? 'Loading…'}</div>;
  }
  const event = controller.currentEvent();

  return (
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto p-3 lg:flex-row lg:overflow-hidden lg:p-4">
      <section className="card flex min-h-[560px] flex-1 flex-col overflow-hidden lg:min-h-0">
        <header className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[15px] font-semibold tracking-tight">{algorithm.name}</h1>
            <span className="bg-accent-soft text-accent-ink rounded-full px-2 py-0.5 text-[11px] font-medium">
              {CATEGORY_LABELS[algorithm.category]}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <p className="sr-only">
              Keyboard shortcuts: space plays or pauses, left and right arrows step, Home and End
              jump to the start or the end, and R generates a new random input.
            </p>
            <div
              className="text-ink-muted hidden items-center gap-3 text-[11px] xl:flex"
              aria-hidden="true"
            >
              {KEYS.map(([key, what]) => (
                <span key={key} className="flex items-center gap-1">
                  <kbd className="border-border bg-surface-alt rounded border px-1 py-px font-mono text-[10px]">
                    {key}
                  </kbd>
                  {what}
                </span>
              ))}
            </div>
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
          </div>
        </header>
        <div className="min-h-0 flex-1">
          <Canvas />
        </div>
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
        <footer className="border-border bg-surface-alt/60 flex flex-wrap items-center gap-3 border-t px-3 py-2">
          <PlaybackControls />
          <Scrubber />
          <SpeedSlider />
        </footer>
      </section>
      <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[380px] lg:min-h-0">
        <div className="card flex min-h-[220px] flex-1 flex-col overflow-hidden lg:min-h-0">
          <div className="border-border flex items-center justify-between border-b px-2 py-1.5">
            <div
              role="tablist"
              aria-label="Code or learn"
              className="flex gap-1"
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
                    'rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-[0.06em] uppercase transition-colors ' +
                    (tab === t ? 'bg-accent-soft text-accent-ink' : 'text-ink-muted hover:text-ink')
                  }
                >
                  {t === 'code' ? 'Code' : 'Learn'}
                </button>
              ))}
            </div>
            {tab === 'code' && event?.line !== undefined && (
              <span className="text-ink-muted pr-2 font-mono text-[10px]">line {event.line}</span>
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
        <div className="card shrink-0">
          <ExplanationPanel
            algorithm={algorithm}
            event={event}
            message={controller.currentMessage()}
            cursor={cursor}
            total={total}
            playing={playing}
          />
        </div>
        <div className="card shrink-0">
          <InputPanel schema={algorithm.inputSchema} />
        </div>
      </div>
    </div>
  );
}
