import { lazy, Suspense } from 'react';
import type { AlgorithmMeta } from '@/engine/registry';
import { ComplexityBadge } from './ComplexityBadge';
import { CopyButton } from './CopyButton';

// The markdown stack is only needed once the drawer has been opened.
const LearnPanel = lazy(() => import('@/components/LearnPanel'));

interface Props {
  algorithm: AlgorithmMeta;
  open: boolean;
}

/**
 * The explainer, the complexity grid and the tags, under the step rather than instead of it.
 *
 * These used to be a tab beside the code and a card in the rail: reading the explainer cost you
 * the listing, and the complexity grid sat between the sentence and the thing it describes. None
 * of it belongs to the current step — it is true of the algorithm whatever the cursor is doing —
 * so it opens underneath, where opening it costs nothing above it.
 *
 * Mounted only while open, so a reader who never opens it never loads the markdown renderer.
 */
export function LearnDrawer({ algorithm, open }: Props) {
  if (!open) return null;
  return (
    <div
      id="learn-drawer"
      className="border-border bg-surface-alt/40 border-t"
      data-testid="learn-drawer"
    >
      <div className="flex flex-wrap items-start gap-x-8 gap-y-5 px-4 py-4">
        <div className="min-w-0 flex-[999_1_360px]">
          <Suspense fallback={<div className="text-ink-muted text-[15px]">Loading…</div>}>
            <LearnPanel key={algorithm.id} algorithmId={algorithm.id} />
          </Suspense>
        </div>
        <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-3">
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
      </div>
    </div>
  );
}
