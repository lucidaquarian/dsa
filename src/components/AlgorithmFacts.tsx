import type { AlgorithmMeta } from '@/engine/registry';
import { ComplexityBadge } from './ComplexityBadge';

/**
 * What is true of the algorithm whatever the cursor is doing: the complexity grid and the tags.
 *
 * These had a card of their own in the rail, under the step sentence, which put the page's most
 * static content next to its most live content and gave both the same weight. They belong with
 * the explainer, which is the other thing on the page that does not change as the trace runs.
 */
export function AlgorithmFacts({ algorithm }: { algorithm: AlgorithmMeta }) {
  return (
    /* Tags first, so the badge's own top rule separates the two halves rather than doubling up
       with the tab bar's border directly above. */
    <div className="border-border flex flex-col gap-3 border-b px-4 py-3">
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
      <ComplexityBadge complexity={algorithm.complexity} />
    </div>
  );
}
