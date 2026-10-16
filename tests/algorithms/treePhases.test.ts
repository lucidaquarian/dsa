import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';

/**
 * The phases the tree pages name, and where they mark them.
 *
 * A page names a place in its algorithm with `t.phase(...)` and marks a thing that just happened
 * with `t.note(...)`; `StepAxis` labels the scrubber from the first channel only. What the axis
 * still works out for itself is arithmetic: a phase on the opening step says nothing its own left
 * end does not, two are the fewest that divide a run, and more than eight do not fit under a
 * slider. So a phase that drifts back onto step 1, or a page that is left holding one, has no axis
 * and says nothing about it — and the catalogue-wide list in `tests/components/stepAxis.test.ts`
 * only names which pages are labelled, not what the labels are or where they sit.
 *
 * These rows are the tree pages that name phases. The labels are patterns because five of them
 * carry a value read from the input, the counts are exact, and the plain markers are listed too:
 * three of these pages were labelled by splitting a sentence in two, and a tick is only worth a
 * step when the step it sits on is one a reader can scrub to and read.
 */

interface Marker {
  at: number;
  label: string;
  phase: boolean;
  line: number | undefined;
  message: string | undefined;
}

const SEEDS = [1, 2, 3, 4, 5, 6];

/** Every marker a page emits, with the step and the sentence a reader stops on. */
function markers(id: string, seed: number): Marker[] {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no page ${id}`);
  return meta.run(meta.generateInput(seed)).events.flatMap((event, i) =>
    event.type === 'note'
      ? [
          {
            // `i + 1` because the cursor counts states: a marker's step is the one after it.
            at: i + 1,
            label: (event as { text: string }).text,
            phase: (event as { phase?: true }).phase === true,
            line: event.line,
            message: event.message,
          },
        ]
      : [],
  );
}

interface Page {
  id: string;
  /** The phases, in the order the run reaches them. */
  phases: RegExp[];
  /** Plain markers, which the axis never draws. */
  plain: string[];
}

const PAGES: Page[] = [
  // The build, then the one stabbing query. 'start' is the opening sentence, so it is a marker
  // and not a phase: it sits on step 1, where the axis's left end already is.
  { id: 'interval-tree', phases: [/^build$/, /^stab \d+$/], plain: ['start'] },
  { id: 'kd-tree', phases: [/^build$/, /^nearest$/], plain: [] },
  // The string is written, then the tree is rebuilt from it; throwing the tree away is the
  // boundary between the two rather than a third phase.
  { id: 'tree-serialise', phases: [/^written$/, /^rebuild$/], plain: [] },
  {
    id: 'order-statistics-tree',
    phases: [/^build$/, /^select \d+(st|nd|rd|th)$/, /^rank \d+$/],
    plain: [],
  },
  { id: 'huffman-tree', phases: [/^merge$/, /^codes$/], plain: [] },
  { id: 'segment-tree-lazy', phases: [/^update \d+(–\d+)?$/, /^query \d+(–\d+)?$/], plain: [] },
  // The tree is built, walked once without pruning, then walked again with it. The build is one
  // step at the front, so it is a marker rather than a phase of its own.
  { id: 'minimax-alpha-beta', phases: [/^minimax$/, /^alpha-beta$/], plain: ['build'] },
];

describe('the phases the tree pages name', () => {
  for (const { id, phases, plain } of PAGES) {
    describe(id, () => {
      it('marks the same phases, in order, on every seed', () => {
        for (const seed of SEEDS) {
          const where = `${id} seed ${String(seed)}`;
          const all = markers(id, seed);
          expect(
            all.filter((m) => !m.phase).map((m) => m.label),
            `${where}: plain markers`,
          ).toEqual(plain);

          const named = all.filter((m) => m.phase);
          const labels = named.map((m) => m.label);
          expect(labels.length, `${where}: ${labels.join(' | ')}`).toBe(phases.length);
          labels.forEach((label, i) => {
            expect(phases[i]?.test(label), `${where}: ${label} against ${String(phases[i])}`).toBe(
              true,
            );
          });
          // A phase on step 1 is a phase the axis throws away, so none of these may sit there.
          expect(Math.min(...named.map((m) => m.at)), `${where}: earliest phase`).toBeGreaterThan(
            1,
          );
          // Two to eight is what the axis draws anything at all for.
          expect(labels.length, where).toBeGreaterThanOrEqual(2);
          expect(labels.length, where).toBeLessThanOrEqual(8);
          expect(new Set(labels).size, where).toBeGreaterThanOrEqual(2);
        }
      });

      it('fits each label under the slider', () => {
        for (const seed of SEEDS)
          for (const { label } of markers(id, seed))
            // Measured ceiling: a label longer than this runs into its neighbour at 240px.
            expect(label.length, `${id} seed ${String(seed)}: ${label}`).toBeLessThanOrEqual(12);
      });

      it('puts every phase on a step that says something', () => {
        // A marker is its own event, so it can be emitted bare — and then the step a reader
        // scrubs to for that tick shows the sentence of the step before it and nothing new.
        for (const seed of SEEDS)
          for (const marker of markers(id, seed)) {
            const where = `${id} seed ${String(seed)}: ${marker.label}`;
            expect(marker.message ?? '', where).not.toBe('');
            expect(typeof marker.line, where).toBe('number');
          }
      });
    });
  }

  it('leaves van Emde Boas plain', () => {
    /*
     * Its one marker is the opening sentence and not a phase, so the axis stays plain, and that
     * is deliberate: both of its phases begin on a step that carries a state event of its own,
     * which a marker cannot ride, so labelling them would mean adding two narration-only steps
     * to a run of eighteen. The reason is written at the marker in
     * `src/algorithms/trees/vanEmdeBoas.ts`; read it before adding a second one here.
     */
    for (const seed of SEEDS) {
      const all = markers('van-emde-boas-tree', seed);
      expect(all.map((m) => m.label)).toEqual(['setup']);
      expect(all[0]?.at).toBe(1);
      expect(all[0]?.phase).toBe(false);
    }
  });
});
