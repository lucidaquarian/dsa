import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { phaseTicks } from '@/components/StepAxis';

/**
 * What the scrubber can say about where you are.
 *
 * Pages mark their own turning points with `t.note(...)` and nothing read them, so a position on
 * the axis meant a fraction of a trace and nothing else. The ticks read those notes — but only
 * where there are enough of them to be phases and few enough to fit, which is a minority of the
 * catalogue and is measured here rather than assumed:
 *
 *   122 of the 299 pages emit no note at all,
 *    75 emit exactly one — almost always 'start', at a step the axis's left end already is,
 *   102 emit between two and thirty-seven, of which 29 are few enough to label.
 *
 * The rest are step markers rather than phases — 'move' thirty-one times on tower-of-hanoi,
 * 'push' seventeen times on a-star — and labelling them would put 'push, push, push' under the
 * slider, which is worse than labelling nothing. Giving those pages real phases is a content
 * pass, not a layout one.
 */

const traceFor = (id: string, seed = 1) => {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no page ${id}`);
  return meta.run(meta.generateInput(seed));
};

const ticksFor = (id: string, seed = 1) => phaseTicks(traceFor(id, seed));

/** Every note the page emits, in order — what the ticks are drawn from. */
const raw = (id: string, seed = 1) =>
  traceFor(id, seed)
    .events.flatMap((event, i) =>
      event.type === 'note' ? [{ at: i + 1, label: (event as { text: string }).text }] : [],
    )
    .filter((tick) => tick.at > 1);

describe('the phases under the scrubber', () => {
  it('labels a page that marks its own passes', () => {
    // Comb sort shrinks the gap each pass and says so, which is exactly what an axis is for.
    expect(ticksFor('comb-sort').map((t) => t.label)).toEqual([
      'gap 10',
      'gap 7',
      'gap 5',
      'gap 3',
      'gap 2',
      'gap 1',
    ]);
    expect(ticksFor('shell-sort').map((t) => t.label)).toEqual(['gap 7', 'gap 3', 'gap 1']);
    expect(ticksFor('list-merge-sort').map((t) => t.label)).toEqual([
      'runs of 1',
      'runs of 2',
      'runs of 4',
    ]);
  });

  it('says a repeated phase once', () => {
    // Comb sort's last two passes are both at gap 1 — it keeps going at 1 until a pass swaps
    // nothing — and the circular list follows next six times before it recognises the head. Both
    // are one phase carrying on, so the axis names it where it starts and not again after that.
    const combNotes = raw('comb-sort').filter((t) => t.label === 'gap 1');
    expect(combNotes).toHaveLength(2);
    expect(ticksFor('comb-sort').filter((t) => t.label === 'gap 1')).toHaveLength(1);
    expect(raw('linked-list-circular').map((t) => t.label)).toEqual([
      'follow next',
      'follow next',
      'follow next',
      'follow next',
      'follow next',
      'follow next',
      'back where we began',
    ]);
    expect(ticksFor('linked-list-circular').map((t) => t.label)).toEqual([
      'follow next',
      'back where we began',
    ]);
  });

  it('does not let the collapse smuggle a step marker in as a phase', () => {
    // A-star says 'push' at seventeen steps and 'goal' at one. Collapsed first that reads as two
    // phases, which is a structure the run has not got, so the count is taken before the
    // collapse and the page stays plain. Measured, collapsing first would label 48 pages
    // instead of 29, and every one of the nineteen it adds is of this kind.
    const notes = raw('a-star').map((t) => t.label);
    expect(notes.length).toBeGreaterThan(8);
    expect(new Set(notes).size).toBe(2);
    expect(ticksFor('a-star')).toEqual([]);
    expect(ticksFor('stack-operations')).toEqual([]);
    expect(ticksFor('heap-sort')).toEqual([]);
  });

  it('puts each tick at the step whose state the note describes', () => {
    const meta = registry.byId('shell-sort');
    if (!meta) throw new Error('no shell-sort');
    const trace = meta.run(meta.generateInput(1));
    for (const tick of phaseTicks(trace)) {
      // The cursor counts states, not events: at `tick.at` the note's event has just been
      // applied, so the event one back is the note itself.
      const event = trace.events[tick.at - 1];
      expect(event?.type).toBe('note');
      expect((event as { text?: string } | undefined)?.text).toBe(tick.label);
      expect(tick.at).toBeGreaterThan(1);
      expect(tick.at).toBeLessThanOrEqual(trace.events.length);
    }
  });

  it('says nothing on a page with one note, or none', () => {
    // Bubble sort's only note is the opening one, at a step the left end of the axis already is.
    expect(ticksFor('bubble-sort')).toEqual([]);
    expect(ticksFor('binary-search')).toEqual([]);
  });

  it('says nothing where the notes are step markers rather than phases', () => {
    // 'move' thirty-one times is not a phase structure, and 33 distinct ones do not fit.
    expect(ticksFor('tower-of-hanoi')).toEqual([]);
    expect(ticksFor('prime-factorisation')).toEqual([]);
  });

  it('never offers more ticks than an axis can label, on any page', () => {
    let labelled = 0;
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(1));
      const ticks = phaseTicks(trace);
      expect(ticks.length, meta.id).toBeLessThanOrEqual(8);
      for (const tick of ticks) {
        expect(tick.at, `${meta.id} tick inside the trace`).toBeLessThanOrEqual(
          trace.events.length,
        );
        expect(tick.label.length, `${meta.id} tick has a label`).toBeGreaterThan(0);
      }
      if (ticks.length > 0) labelled++;
    }
    // 29 at the time of writing. The bound is loose because a new page with notes legitimately
    // moves it, and tight enough that the rule going wrong in either direction — every page
    // labelled, or none — fails here rather than being discovered on the page.
    expect(labelled).toBeGreaterThanOrEqual(20);
    expect(labelled).toBeLessThanOrEqual(50);
  });
});
