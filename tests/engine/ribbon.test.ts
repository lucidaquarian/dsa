import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { ribbonOf, RIBBON_BUCKETS, stateOfStep } from '@/engine/ribbon';
import type { Trace } from '@/engine/trace';

/** Runs a page at a fixed seed. */
function traceFor(id: string): Trace {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no such algorithm: ${id}`);
  return meta.run(meta.generateInput(3));
}

describe('the run ribbon', () => {
  it('draws one mark per step while the run is shorter than the strip', () => {
    // A short run should look short. Nine fat blocks is a fact about binary search that the
    // step counter never managed to convey.
    const trace = traceFor('binary-search');
    const marks = ribbonOf(trace);
    expect(trace.events.length).toBeLessThan(RIBBON_BUCKETS);
    expect(marks).toHaveLength(trace.events.length);
  });

  it('never draws more marks than it has room for', () => {
    const trace = traceFor('bubble-sort');
    expect(trace.events.length).toBeGreaterThan(RIBBON_BUCKETS);
    expect(ribbonOf(trace)).toHaveLength(RIBBON_BUCKETS);
    expect(ribbonOf(trace, 40)).toHaveLength(40);
  });

  it('keeps the notable state when a bucket holds several', () => {
    // The whole downsampling argument. Compares outnumber everything in most algorithms, so
    // picking the commonest state per bucket would paint every sort the same blue and hide the
    // events that tell one from another.
    const events = [
      { type: 'compare', indices: [0, 1] },
      { type: 'compare', indices: [1, 2] },
      { type: 'swap', indices: [0, 1] },
      { type: 'compare', indices: [2, 3] },
    ];
    const trace = { events } as unknown as Trace;
    expect(ribbonOf(trace, 1)).toEqual(['swap']);
  });

  it('is empty for an empty or absent trace rather than throwing', () => {
    expect(ribbonOf(null)).toEqual([]);
    expect(ribbonOf({ events: [] } as unknown as Trace)).toEqual([]);
    expect(ribbonOf(traceFor('bubble-sort'), 0)).toEqual([]);
  });

  it('gives the same strip for the same trace', () => {
    const trace = traceFor('quick-sort');
    expect(ribbonOf(trace)).toEqual(ribbonOf(trace));
  });

  it('reads a step through the same map the legend uses', () => {
    expect(stateOfStep({ type: 'swap', indices: [0, 1] })).toBe('swap');
    expect(stateOfStep({ type: 'markSorted', index: 0 })).toBe('sorted');
    // A `visit` implies both the node in hand and the visited set; the strip shows the former,
    // because that is what happened *at this step*.
    expect(stateOfStep({ type: 'visit', id: 'a' })).toBe('active');
    expect(stateOfStep({ type: 'nothing-of-the-sort' })).toBeNull();
    expect(stateOfStep(null)).toBeNull();
  });

  it('holds on the longest trace in the catalogue, at phone width', () => {
    // The risk this feature carried: sub-pixel ticks alias into banding that misreports the
    // shape of a run, which is the one thing the strip exists to show. The rule is tested on
    // the worst case in the catalogue rather than on a sort that happens to be convenient.
    let longest = { id: '', steps: 0 };
    for (const meta of registry.all) {
      const steps = meta.run(meta.generateInput(3)).events.length;
      if (steps > longest.steps) longest = { id: meta.id, steps };
    }
    expect(longest.steps).toBeGreaterThan(RIBBON_BUCKETS);

    const trace = traceFor(longest.id);
    for (const width of [RIBBON_BUCKETS, 360, 160, 40, 1]) {
      const marks = ribbonOf(trace, width);
      const expected = Math.min(width, trace.events.length);
      expect(marks, `${longest.id} at ${String(width)}`).toHaveLength(expected);
      // Every slot is filled in: a hole would draw as a gap the run never had.
      expect(marks.every((m) => m === null || typeof m === 'string')).toBe(true);
      expect(marks.some((m) => m !== null)).toBe(true);
    }
  });
});
