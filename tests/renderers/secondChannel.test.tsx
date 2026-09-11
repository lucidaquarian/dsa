import { cleanup, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import type { StructureKind } from '@/engine/trace';
import { renderStructure } from '@/renderers';

/**
 * Where colour is not the only thing carrying a state.
 *
 * `compare` against `visited` is blue against purple: ΔE 39 for normal vision and 2.7 for a
 * deuteranope, who sees one colour. On a traversal those two are the node in hand and the nodes
 * already done, which is the whole subject of the page, so the pair needs a second channel —
 * `tests/theme/contrast.test.ts` measures the collapse and names this as the answer to it.
 *
 * That claim used to be a sentence in a table: "GraphRenderer rings a visited node". True, and
 * narrower than it sounded — a hundred pages across all seven structure kinds paint a visited
 * state, and only the fifty-two graph ones drew the ring. This draws the catalogue and checks,
 * rather than believing the sentence.
 */

const WIDTH = 800;
const HEIGHT = 400;
const SAMPLES = 6;

/** Kinds whose visited elements carry a mark. A kind joins by its renderer drawing one. */
const MARKED: readonly StructureKind[] = [
  'array',
  'composite',
  'graph',
  'grid',
  'hash',
  'linked',
  'tree',
];

/** The three marks, one per shape: see `src/renderers/marks.tsx` for why it goes by shape. */
const MARK =
  '[data-testid="visited-halo"], [data-testid="visited-dash"], [data-testid="visited-hatch"]';

interface Sweep {
  /** Pages that painted a visited node, by structure kind. */
  pages: Map<StructureKind, Set<string>>;
  /** `kind/page` for every visited node drawn without the mark inside it. */
  unmarked: string[];
}

/** Draws the whole catalogue at seven cursors a page and reports what wore the ring. */
function sweep(): Sweep {
  const pages = new Map<StructureKind, Set<string>>();
  const unmarked: string[] = [];
  for (const meta of registry.all) {
    let trace;
    try {
      trace = meta.run(meta.generateInput(1));
    } catch {
      continue;
    }
    const last = trace.events.length;
    for (let s = 0; s <= SAMPLES; s++) {
      const cursor = Math.round((last * s) / SAMPLES);
      const snapshot =
        cursor === 0 ? trace.initial : (trace.snapshots[cursor - 1] ?? trace.initial);
      const event = cursor === 0 ? null : (trace.events[cursor - 1] ?? null);
      render(renderStructure(trace, snapshot, event, WIDTH, HEIGHT));
      const drawn = document.querySelectorAll('[data-state="visited"]');
      if (drawn.length > 0) {
        const set = pages.get(trace.structure) ?? new Set<string>();
        set.add(meta.id);
        pages.set(trace.structure, set);
        if (MARKED.includes(trace.structure)) {
          for (const node of drawn) {
            // A node wears the ring, an edge is dashed, a rectangle is hatched.
            if (node.querySelector(MARK) === null) {
              unmarked.push(
                `${trace.structure}/${meta.id}/${node.getAttribute('data-testid') ?? '?'}`,
              );
            }
          }
        }
      }
      cleanup();
    }
  }
  return { pages, unmarked };
}

describe('a visited node is not told by its colour alone', () => {
  // One pass over the catalogue, shared: drawing every page at seven cursors takes some seconds.
  const found = sweep();
  const count = (kind: string): number => found.pages.get(kind as StructureKind)?.size ?? 0;

  it('marks every visited element the catalogue draws', () => {
    // The fix is always the same: inside the element that carries `data-state`, draw the mark
    // its shape takes — the ring for a node, the dash for an edge, `VisitedHatch` for a
    // rectangle. The message names the page and what kind of element it was.
    expect([...new Set(found.unmarked)].sort()).toEqual([]);
  });

  it('actually drew the pages it claims to have checked', () => {
    // Otherwise a renderer that silently produced nothing under jsdom passes the assertion above
    // by drawing no visited nodes at all, which is exactly how a sweep like this rots.
    // Hash is the one kind with a single page painting it, so it is held at one rather than six.
    for (const kind of MARKED) {
      expect(count(kind), `${kind} pages painting a visited state`).toBeGreaterThanOrEqual(
        kind === 'hash' ? 1 : 6,
      );
    }
  });

  it('leaves no kind unaccounted for', () => {
    // A new structure kind that paints a visited state has to be given a mark, and silence is
    // the failure this catches: it would otherwise be swept and skipped.
    const known = new Set<string>(MARKED);
    expect([...found.pages.keys()].filter((kind) => !known.has(kind))).toEqual([]);
  });
});
