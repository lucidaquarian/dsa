import { describe, expect, it } from 'vitest';
import { ArrayTracer } from '@/engine/tracer';

describe('ArrayTracer', () => {
  it('records one snapshot per event and freezes them', () => {
    const t = ArrayTracer.fromValues([3, 1, 2]);
    t.compare(0, 1);
    t.swap(0, 1);
    const trace = t.finish();
    expect(trace.events).toHaveLength(2);
    expect(trace.snapshots).toHaveLength(2);
    expect(Object.isFrozen(trace.initial)).toBe(true);
    expect(Object.isFrozen(trace.snapshots[1])).toBe(true);
    expect(Object.isFrozen(trace.snapshots[1]?.elements)).toBe(true);
    expect(trace.initial.elements.map((e) => e.value)).toEqual([3, 1, 2]);
    expect(trace.snapshots[1]?.elements.map((e) => e.value)).toEqual([1, 3, 2]);
  });

  it('does not alias the caller-provided initial state', () => {
    const values = [1, 2];
    const t = ArrayTracer.fromValues(values);
    values.push(99);
    expect(t.size()).toBe(2);
  });

  it('attaches pending line and message to the next emit only', () => {
    const t = ArrayTracer.fromValues([2, 1]);
    t.line(4).say('Comparing').compare(0, 1);
    t.swap(0, 1);
    const trace = t.finish();
    expect(trace.events[0]).toMatchObject({ type: 'compare', line: 4, message: 'Comparing' });
    expect(trace.events[1]).not.toHaveProperty('line');
    expect(trace.events[1]).not.toHaveProperty('message');
  });

  it('explicit line/message on emit win over pending values', () => {
    const t = ArrayTracer.fromValues([1]);
    t.line(1).emit({ type: 'note', text: 'x', line: 9 });
    expect(t.finish().events[0]?.line).toBe(9);
  });

  it('reads current values through get/values', () => {
    const t = ArrayTracer.fromValues([9, 4]);
    t.swap(0, 1);
    expect(t.get(0)).toBe(4);
    expect(t.values()).toEqual([4, 9]);
    expect(() => t.get(5)).toThrow(RangeError);
  });

  it('rejects finish() with a dangling line() or say()', () => {
    const t = ArrayTracer.fromValues([1]);
    t.line(2);
    expect(() => t.finish()).toThrow(/pending/);
  });

  it('rejects emit() after finish()', () => {
    const t = ArrayTracer.fromValues([1]);
    t.finish();
    expect(() => {
      t.note('late');
    }).toThrow(/finish/);
  });

  it('does not freeze arrays the caller passed into an event', () => {
    const t = ArrayTracer.fromValues([1, 2]);
    const scratch: number[] = [];
    t.aux(scratch);
    scratch.push(5);
    t.aux(scratch);
    const trace = t.finish();
    expect(trace.snapshots[0]?.aux).toEqual([]);
    expect(trace.snapshots[1]?.aux).toEqual([5]);
    expect(Object.isFrozen(trace.events[1])).toBe(true);
  });

  it('does not freeze or alias objects stored in the snapshot by reference', () => {
    const t = ArrayTracer.fromValues([1]);
    const queue = { items: [1, 2] };
    t.auxiliary('queue', 'queue', queue);
    expect(Object.isFrozen(queue)).toBe(false);
    queue.items.push(3);
    const trace = t.finish();
    expect(trace.snapshots[0]?.auxiliary.queue?.state).toEqual({ items: [1, 2] });
  });

  it('applies default weights only at playback time (events carry none)', () => {
    const t = ArrayTracer.fromValues([1, 2]);
    t.emit({ type: 'compare', indices: [0, 1], duration: 3 });
    t.compare(0, 1);
    const trace = t.finish();
    expect(trace.events[0]?.duration).toBe(3);
    expect(trace.events[1]?.duration).toBeUndefined();
  });
});

/**
 * A step that is armed and never emitted.
 *
 * `line()` and `say()` set up the *next* event rather than emitting one, so arming twice with no
 * event in between used to throw the first away without a sound. That is how 25 pages came to
 * drop sentences their authors had written — openings that explain what the page is about,
 * mostly, because an opening is armed and then the first step of the loop arms its own.
 * `finish()` has always refused a step left pending at the end; this is the same rule in the
 * middle of a run.
 */
describe('a step armed twice', () => {
  it('refuses a second line while one is still pending', () => {
    const t = ArrayTracer.fromValues([1, 2]);
    t.line(3);
    expect(() => t.line(4)).toThrow(/line 3 still pending/);
  });

  it('refuses a second sentence while one is still pending', () => {
    const t = ArrayTracer.fromValues([1, 2]);
    t.say('the first thing');
    expect(() => t.say('the second thing')).toThrow(/"the first thing" was never/);
  });

  it('allows the same pair again once something has been emitted', () => {
    const t = ArrayTracer.fromValues([1, 2]);
    t.line(3).say('comparing').compare(0, 1);
    t.line(3).say('comparing again').compare(0, 1);
    const trace = t.finish();
    expect(trace.events.map((e) => e.message)).toEqual(['comparing', 'comparing again']);
    expect(trace.events.map((e) => e.line)).toEqual([3, 3]);
  });

  it('lets a sentence be armed on its own, for a step that arms the line itself', () => {
    // How a loop body that sets its own line carries an opening sentence into its first step.
    const t = ArrayTracer.fromValues([1, 2]);
    t.say('the opening');
    t.line(7).compare(0, 1);
    const trace = t.finish();
    expect(trace.events[0]?.message).toBe('the opening');
    expect(trace.events[0]?.line).toBe(7);
  });
});
