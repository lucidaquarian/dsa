import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { phaseTicks } from '@/components/StepAxis';

/**
 * The label sets of the geometry and searching pages, page by page.
 *
 * `tests/components/stepAxis.test.ts` owns the rule — which markers become ticks, and the
 * catalogue-wide list of which pages are labelled at all. That list says a page is labelled and
 * nothing about what its labels say, so a page whose phases are renamed or reordered passes it
 * without comment. This file holds the texts, so such a page fails here and says which page and
 * which label.
 *
 * Only the pages whose ticks hold on every input the schema allows are pinned. Several labelled
 * pages are input-dependent on purpose — one phase is not an axis, and a search that terminates
 * in one round or a window that selects no slab legitimately has one phase or none — so pinning
 * those would pin an arbitrary seed rather than a claim.
 */

const ticksFor = (id: string, input?: unknown) => {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no page ${id}`);
  return phaseTicks(meta.run(input ?? meta.generateInput(1)));
};

const labels = (id: string, input?: unknown) => ticksFor(id, input).map((tick) => tick.label);

describe('the labels each phase page puts under the scrubber', () => {
  it('names the two halves and the strip on closest pair', () => {
    // The recursion's own shape: the left half's whole descent, the right half's, and then the
    // strip that joins them. Only the top level's two calls are named — naming every call would
    // be a label per recursion step — so the set is the same three on every input.
    expect(labels('closest-pair')).toEqual(['left half', 'right half', 'strip']);
    expect(labels('closest-pair', { points: 5, arrangement: 1 })).toEqual([
      'left half',
      'right half',
      'strip',
    ]);
    expect(labels('closest-pair', { points: 10, arrangement: 1 })).toEqual([
      'left half',
      'right half',
      'strip',
    ]);
  });

  it('names the two sweeps on monotone chain', () => {
    // Two sweeps over the same points, and the first candidate of each opens one. The Points
    // field is clamped to 5..10, so the fewer-than-three early return is unreachable from the
    // schema and there is no input on which these two go away. Swept over every arrangement the
    // panel offers rather than the generator's own, which is why this is the whole schema and not
    // a seed.
    expect(labels('monotone-chain')).toEqual(['lower hull', 'upper hull']);
    for (const arrangement of ['scattered', 'few on the hull', 'all on the hull', 'along an edge'])
      for (const points of [5, 8, 10])
        expect(
          labels('monotone-chain', { points, arrangement }),
          `${arrangement}/${points}`,
        ).toEqual(['lower hull', 'upper hull']);
  });
});
