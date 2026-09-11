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
 * node, and only the fifty-two graph ones drew the ring. This draws the catalogue and checks,
 * rather than believing the sentence.
 */

const WIDTH = 800;
const HEIGHT = 400;
const SAMPLES = 6;

/**
 * Kinds whose visited nodes wear the ring. A kind is added here by giving its renderer the mark,
 * never by moving a page out of the list below: the point of the split is that the second list
 * is a debt with a number on it.
 */
const RINGED: readonly StructureKind[] = ['graph', 'linked', 'tree'];

/**
 * Kinds that still paint a visited state in hue alone, with the pages affected. A bar, a table
 * cell and a hash slot each need a mark of their own — the ring is a shape for a node — and that
 * is not designed yet. The counts are here so the debt is a size rather than a shrug; they come
 * from this sweep, so a new page in one of these families moves the number and the test says so.
 */
const UNRINGED: Readonly<Record<string, number>> = {
  array: 6,
  composite: 11,
  grid: 11,
  hash: 1,
};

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
        if (RINGED.includes(trace.structure)) {
          for (const node of drawn) {
            // A node wears the ring; an edge, which has no inside to ring, is dashed.
            if (
              node.querySelector('[data-testid="visited-halo"], [data-testid="visited-dash"]') ===
              null
            ) {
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

  it('rings every visited node the renderers that mark them draw', () => {
    // The fix is the same wherever this fails: inside the element that carries `data-state`,
    // draw the ring a node wears (`GraphRenderer`) or dash the line an edge is (the same file,
    // one branch down). The message names the page and which of the two it was.
    expect([...new Set(found.unmarked)].sort()).toEqual([]);
  });

  it('actually drew the pages it claims to have checked', () => {
    // Otherwise a renderer that silently produced nothing under jsdom passes the assertion above
    // by drawing no visited nodes at all, which is exactly how a sweep like this rots.
    for (const kind of RINGED) {
      expect(count(kind), `${kind} pages painting a visited node`).toBeGreaterThan(5);
    }
  });

  it('keeps the count of what is still told by hue alone', () => {
    // Not a pass mark: a bar, a table cell and a hash slot each want a mark of their own, and
    // none is designed yet. This is the size of that, and it moves when the catalogue does.
    const remaining = Object.fromEntries(Object.keys(UNRINGED).map((kind) => [kind, count(kind)]));
    expect(remaining).toEqual(UNRINGED);
  });

  it('leaves no kind unaccounted for', () => {
    // A new structure kind that paints a visited node belongs in one list or the other, and
    // silence is the failure this catches.
    const known = new Set<string>([...RINGED, ...Object.keys(UNRINGED)]);
    expect([...found.pages.keys()].filter((kind) => !known.has(kind))).toEqual([]);
  });
});
