import { cleanup, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { legendFor } from '@/engine/legend';
import type { AlgorithmMeta } from '@/engine/registry';
import type { StructureKind } from '@/engine/trace';
import { renderStructure } from '@/renderers';

/**
 * The legend is written from the trace; the picture is drawn from the snapshots. Nothing held the
 * two together, and they drifted — a `visit` carries no `style`, the legend knew only the four
 * array events, and every traversal in the catalogue drew visited nodes the key never mentioned.
 * That one was found by hand. Run across all of the pages, this found twenty-five more: every
 * dynamic-programming table drawing a blue dependency cell, and the hash pages drawing a probe.
 *
 * It works by rendering rather than by reading the renderers' source, so it survives a refactor
 * of how they assign their tokens — and rendering turned out to be enough, which is why that
 * assignment did not need extracting to a shared module after all.
 */

const WIDTH = 800;
const HEIGHT = 400;

/** How many cursors to draw per page, spread over the whole trace. */
const SAMPLES = 6;

/**
 * `default` is the absence of a state and is listed only once something else is coloured, so a
 * page that colours nothing legitimately draws it against an empty legend.
 */
const ALWAYS_ALLOWED = new Set(['default']);

/** Every distinct `data-state` a page paints across `SAMPLES` cursors. */
function statesDrawn(meta: AlgorithmMeta): { kind: StructureKind; drawn: Set<string> } | null {
  let trace;
  try {
    trace = meta.run(meta.generateInput(1));
  } catch {
    return null;
  }
  const drawn = new Set<string>();
  const last = trace.events.length;
  for (let s = 0; s <= SAMPLES; s++) {
    const cursor = Math.round((last * s) / SAMPLES);
    const snapshot = cursor === 0 ? trace.initial : (trace.snapshots[cursor - 1] ?? trace.initial);
    const event = cursor === 0 ? null : (trace.events[cursor - 1] ?? null);
    render(renderStructure(trace, snapshot, event, WIDTH, HEIGHT));
    for (const el of document.querySelectorAll('[data-state]')) {
      const state = el.getAttribute('data-state');
      if (state !== null && state !== '') drawn.add(state);
    }
    cleanup();
  }
  return { kind: trace.structure, drawn };
}

interface Audit {
  kinds: Set<StructureKind>;
  unlisted: string[];
  drawnAnything: number;
}

/** Draws the whole catalogue once and reports what it found. */
function audit(): Audit {
  const kinds = new Set<StructureKind>();
  const unlisted: string[] = [];
  let drawnAnything = 0;
  for (const meta of registry.all) {
    const result = statesDrawn(meta);
    if (!result) continue;
    kinds.add(result.kind);
    if (result.drawn.size > 1) drawnAnything++;
    const listed = new Set<string>(legendFor(meta.run(meta.generateInput(1))).map((e) => e.token));
    const missing = [...result.drawn].filter((s) => !listed.has(s) && !ALWAYS_ALLOWED.has(s));
    if (missing.length > 0) unlisted.push(`${meta.id} draws ${missing.sort().join(', ')}`);
  }
  return { kinds, unlisted, drawnAnything };
}

describe('the legend names every state the page draws', () => {
  // One pass over the catalogue, shared by the assertions below: drawing every page at seven
  // cursors each takes about fifteen seconds, and repeating it per assertion would triple that.
  const found = audit();

  it('leaves no page drawing a state its own legend omits', () => {
    // The fix is always the same, so the message names the pages and the states rather than
    // leaving whoever reads it to go looking: add the event that produces them to `IMPLIED` in
    // `engine/legend`, taking the mapping from what the renderer actually does.
    expect(
      found.unlisted,
      `${String(found.unlisted.length)} page(s) draw an unlisted state`,
    ).toEqual([]);
  });

  it('actually drew the catalogue, rather than passing on an empty room', () => {
    // A renderer that silently produced no marked elements under jsdom would make the assertion
    // above pass vacuously, which is exactly how a guard like this rots.
    expect(found.drawnAnything).toBeGreaterThan(registry.all.length / 2);
  });

  it('exercised every structure kind the catalogue produces', () => {
    expect([...found.kinds].sort()).toEqual([
      'array',
      'composite',
      'graph',
      'grid',
      'hash',
      'linked',
      'tree',
    ]);
  });
});
