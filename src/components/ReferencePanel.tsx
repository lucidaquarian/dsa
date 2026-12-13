import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { nextInCurriculum, positionInStage } from '@/engine/curriculum';
import type { ReferenceTab } from '@/hooks/useReferencePanel';
import { REFERENCE_TABS, useReferencePanel } from '@/hooks/useReferencePanel';
import type { AlgorithmMeta } from '@/engine/registry';
import { CodePanel } from './CodePanel';
import { ComplexityBadge } from './ComplexityBadge';
import { CopyButton } from './CopyButton';
import { InputForm, useStagedInput } from './InputButton';

// The markdown stack is only needed once the explainer has actually been asked for.
const LearnPanel = lazy(() => import('@/components/LearnPanel'));

const TABS = REFERENCE_TABS;
const LABEL: Record<ReferenceTab, string> = { code: 'Code', learn: 'Explainer', input: 'Input' };

interface Props {
  algorithm: AlgorithmMeta;
  activeLine: number | null;
}

/**
 * Four cards become one panel, above `lg`.
 *
 * The page used to put the listing beside the drawing, the explainer in a drawer underneath, the
 * input behind a popover in the header and the curriculum in a card at the foot — four surfaces
 * for the three things that are reference rather than step, plus the place in the course. Each
 * was in the right place on its own and the set of them read as four, which is what the design
 * pass called out.
 *
 * The honest cost of collecting them is the one this page's own history warns about: a tab is a
 * choice, and reading the explainer behind one costs you the listing. That is why the drawer
 * existed. Two things pay for it here. The explainer is read once and the listing is read every
 * step, so `code` is the tab you land on and the one you return to; and the panel collapses, so
 * the trade a reader actually makes is between reference and *drawing*, on a control that says so,
 * rather than between two kinds of reference on a control that does not.
 *
 * Below `lg` none of this applies: a phone has room for the drawing, the sentence and one line of
 * code, so it keeps `CodeLine`, the drawer and the popover, and this does not render at all.
 */
export function ReferencePanel({ algorithm, activeLine }: Props) {
  // Not `useState`: the page renders 'Loading…' over this card while the next trace is built, so
  // state held here is lost on every move to another algorithm.
  const { view, setOpen, setTab } = useReferencePanel();
  const { open, tab } = view;
  const staging = useStagedInput();
  const place = positionInStage(algorithm.id);
  const nextId = nextInCurriculum(algorithm.id);
  const next = nextId === undefined ? undefined : registry.byId(nextId);

  if (!open) {
    return (
      <div className="border-border hidden shrink-0 flex-col items-center border-l py-3 lg:flex lg:w-10">
        <button
          type="button"
          className="tap flex h-8 w-8 items-center justify-center rounded-lg"
          aria-expanded={false}
          aria-controls="reference-panel"
          title="Show the code, the explainer and the input"
          data-testid="reference-show"
          onClick={() => {
            setOpen(true);
          }}
        >
          <Chevron direction="left" />
        </button>
        {/* So the strip says what it reopens rather than reading as a stray button. */}
        <span
          className="text-ink-muted mt-3 text-[10px] font-semibold tracking-[0.08em]"
          style={{ writingMode: 'vertical-rl' }}
          aria-hidden="true"
        >
          REFERENCE
        </span>
      </div>
    );
  }

  return (
    <div
      id="reference-panel"
      className="border-border bg-surface-alt/40 hidden min-h-0 flex-col border-l lg:flex lg:w-[352px] xl:w-[400px]"
      data-testid="reference-panel"
    >
      <div className="border-border flex items-center border-b px-1">
        <div role="tablist" aria-label="Reference" className="flex min-w-0 flex-1">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`reference-tab-${name}`}
              aria-selected={tab === name}
              aria-controls="reference-tabpanel"
              tabIndex={tab === name ? 0 : -1}
              className={
                'tap px-3 py-2.5 text-[12px] whitespace-nowrap transition-colors ' +
                (tab === name
                  ? 'text-ink border-b-2 font-bold'
                  : 'text-ink-muted hover:text-ink font-medium')
              }
              style={tab === name ? { borderBottomColor: 'var(--color-accent)' } : undefined}
              onClick={() => {
                setTab(name);
              }}
              onKeyDown={(e) => {
                // A tablist is one stop and the arrows move within it, so the panel is three
                // keystrokes from the canvas rather than three tab stops.
                const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (step === 0) return;
                e.preventDefault();
                const at = TABS.indexOf(name);
                const to = TABS[(at + step + TABS.length) % TABS.length];
                if (to) {
                  setTab(to);
                  document.getElementById(`reference-tab-${to}`)?.focus();
                }
              }}
            >
              {LABEL[name]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="tap mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
          aria-expanded={true}
          aria-controls="reference-panel"
          title="Hide the panel and give the drawing the room"
          data-testid="reference-hide"
          onClick={() => {
            setOpen(false);
          }}
        >
          <Chevron direction="right" />
        </button>
      </div>

      <div
        role="tabpanel"
        id="reference-tabpanel"
        aria-labelledby={`reference-tab-${tab}`}
        className="scroll-thin min-h-0 flex-1 overflow-y-auto"
      >
        {tab === 'code' && (
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-baseline justify-between gap-2 px-3.5 pt-2.5 pb-1.5">
              <span className="panel-title">Running now</span>
              {activeLine !== null && (
                <span className="text-ink-muted font-mono text-[11px] tabular-nums">
                  line {activeLine}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1">
              <CodePanel source={algorithm.source.ts} activeLine={activeLine} />
            </div>
          </div>
        )}
        {tab === 'learn' && (
          <div className="flex flex-col gap-3 px-3.5 py-3">
            <Suspense fallback={<div className="text-ink-muted text-sm">Loading…</div>}>
              <LearnPanel key={algorithm.id} algorithmId={algorithm.id} />
            </Suspense>
            <ComplexityBadge complexity={algorithm.complexity} />
            <div className="flex flex-wrap gap-1.5">
              {algorithm.tags.map((tag) => (
                <span
                  key={tag}
                  className="bg-surface-alt text-ink-muted rounded-full px-2.5 py-0.5 text-[11px]"
                >
                  {tag}
                </span>
              ))}
            </div>
            <CopyButton text={algorithm.source.ts} label={`the ${algorithm.name} source`} />
          </div>
        )}
        {tab === 'input' && (
          <div className="px-3.5 py-3">
            <InputForm schema={algorithm.inputSchema} staging={staging} />
          </div>
        )}
      </div>

      {/* Where the page sits in the course, on the panel's own foot rather than in a fifth card. */}
      {(place ?? next) && (
        <div className="border-border flex items-center gap-2.5 border-t px-3.5 py-2.5">
          {place && (
            <>
              <span className="text-ink-muted text-[10.5px] font-semibold tracking-[0.04em]">
                STAGE {place.number}
              </span>
              <div
                className="bg-surface-alt h-[5px] min-w-0 flex-1 overflow-hidden rounded-full"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={place.size}
                aria-valuenow={place.index}
                aria-label={`${place.index} of ${place.size} in stage ${String(place.number)}`}
              >
                <div
                  className="bg-sprout h-full rounded-full"
                  style={{ width: `${String((place.index / place.size) * 100)}%` }}
                />
              </div>
              <span className="text-ink-muted text-[10.5px] font-semibold tabular-nums">
                {place.index} / {place.size}
              </span>
            </>
          )}
          {next && (
            <Link
              to={`/${next.category}/${next.id}`}
              className="btn btn-on shrink-0 px-2.5 py-1 text-[11px]"
              title={next.name}
            >
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="var(--color-ink-muted)"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={direction === 'right' ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} />
    </svg>
  );
}
