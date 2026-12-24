import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Canvas } from '@/components/Canvas';
import { CanvasLegend } from '@/components/CanvasLegend';
import { CoachMark } from '@/components/CoachMarks';
import { CodeLine } from '@/components/CodePane';
import { CurriculumNav } from '@/components/CurriculumNav';
import { InputButton } from '@/components/InputButton';
import { LearnDrawer } from '@/components/LearnDrawer';
import { ReferencePanel } from '@/components/ReferencePanel';
import { PlaybackControls } from '@/components/PlaybackControls';
import { Scrubber } from '@/components/Scrubber';
import { ShareButton } from '@/components/ShareButton';
import { ShortcutsHelp } from '@/components/ShortcutsHelp';
import { SpeedSlider } from '@/components/SpeedSlider';
import { StepBand } from '@/components/StepBand';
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

/**
 * One step, in one place.
 *
 * A step is three things — what moved, which line moved it, and why — and they used to be in
 * three boxes: the drawing in a card on the left, the listing behind a tab on the right, and the
 * sentence that explains both of them in the narrowest card on the page, under a complexity grid
 * that belongs to the algorithm rather than to the step. Reading the explainer cost you the
 * listing, because they shared the tabs; editing the input changed the drawing from three cards
 * away, and the only place that said so was a line of red under the canvas.
 *
 * So: the drawing and the listing are two panes of one card, the sentence spans both of them, the
 * transport is one row under it, and everything that is true of the algorithm rather than of this
 * step — the explainer, the complexity, the tags — is a drawer that opens underneath, where
 * opening it costs nothing above it. The input is a popover on its own button, which is where the
 * difference between edited and run can be said.
 *
 * On a phone the drawing and the sentence are the one card that must never be scrolled apart, the
 * listing is the single live line with the rest a tap away, and the transport is pinned to the
 * foot of the screen where the play button is always under a thumb.
 */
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
  const [learnOpen, setLearnOpen] = useState(false);

  // Hooks run for every render, including the loading one, so both of these sit above the early
  // return and no-op until the trace for this page has actually arrived.
  useProgressRecorder(algorithm?.id === algorithmId ? algorithmId : '', cursor, total);
  const { correct, total: answered } = quiz.score;
  useEffect(() => {
    if (answered === 0) return;
    recordQuizScore(algorithmId, correct, answered);
  }, [algorithmId, correct, answered]);

  if (algorithm?.id !== algorithmId) {
    return <div className="p-6 text-[15px]">{error ?? 'Loading…'}</div>;
  }
  const event = controller.currentEvent();
  const place = positionInStage(algorithm.id);
  const line = event?.line ?? null;

  return (
    // The pinned transport sits over the page on a phone, so the column ends above it rather
    // than under it — without the padding the last card is unreachable behind the controls.
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto p-3 pb-28 lg:overflow-hidden lg:p-4 lg:pb-4">
      <header className="panel flex shrink-0 flex-wrap items-start justify-between gap-x-3 gap-y-2.5 px-4 py-3">
        <div className="flex min-w-0 flex-col gap-1">
          {/* Where the page sits, spelled out. The sidebar shows it too, but it is a scroll
              away on a long topic and gone entirely once the drawer closes on a phone. */}
          <nav
            aria-label="Breadcrumb"
            className="text-ink-muted flex items-center gap-1.5 text-[13px]"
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
            <h1 className="text-[24px] leading-tight font-bold tracking-tight">{algorithm.name}</h1>
            {place && (
              <Link
                to={`/curriculum#${place.stage.id}`}
                title={place.stage.title}
                className="bg-sprout-soft text-sprout-ink tap rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap"
              >
                Stage {place.number}, page {place.index} of {place.size}
              </Link>
            )}
            {/* The one figure worth carrying at the top. The rest of the grid, and the space
                bound, are in the drawer with the explainer they belong to. */}
            <span className="text-ink-muted text-[13px] tabular-nums">
              {algorithm.complexity.time.average} average
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* The keys work whether or not the panel behind "?" has ever been opened, so the
              sentence that announces them is always here rather than inside it. */}
          <p className="sr-only">
            Keyboard shortcuts: space plays or pauses, left and right arrows step, Home and End jump
            to the start or the end, and R generates a new random input.
          </p>
          <InputButton schema={algorithm.inputSchema} />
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
          {/* In the header with the other page-wide toggles rather than in the transport, which
              is pinned over the page on a phone and has to stay the transport. */}
          <button
            type="button"
            className={(learnOpen ? 'btn btn-on' : 'btn') + ' lg:hidden'}
            aria-expanded={learnOpen}
            aria-controls="learn-drawer"
            onClick={() => {
              setLearnOpen((v) => !v);
            }}
            title="How it works, and what it costs"
          >
            Learn
          </button>
          <ShareButton />
          <ShortcutsHelp />
        </div>
      </header>

      <section
        aria-label="Current step"
        className="plate relative flex min-h-[420px] flex-1 flex-col overflow-hidden lg:min-h-0"
      >
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1">
              <Canvas />
            </div>
            <CanvasLegend />
          </div>
          <ReferencePanel algorithm={algorithm} activeLine={line} />
        </div>
        <CoachMark step={2} place="above" />
        <StepBand
          event={event}
          message={controller.currentMessage()}
          cursor={cursor}
          total={total}
          playing={playing}
          error={error}
          quiz={quiz}
        />
        {/*
          Pinned to the foot of the screen on a phone. Inside the plate it sat wherever the canvas
          happened to end — halfway up on a short trace, off the bottom on a tall one — and the
          play button is the one control that has to be under a thumb at all times.
        */}
        <footer className="border-border bg-surface-raised fixed inset-x-0 bottom-[var(--footer-h)] z-20 flex flex-wrap items-center gap-3 border-t px-3 py-2 lg:bottom-auto lg:bg-surface-alt/60 lg:static lg:z-auto">
          <CoachMark step={1} place="above" />
          <PlaybackControls />
          <Scrubber />
          <SpeedSlider />
        </footer>
        <div className="lg:hidden">
          <LearnDrawer algorithm={algorithm} open={learnOpen} />
        </div>
      </section>

      <CodeLine source={algorithm.source.ts} activeLine={line} />
      <div className="contents lg:hidden">
        <CurriculumNav algorithmId={algorithm.id} />
      </div>
    </div>
  );
}
