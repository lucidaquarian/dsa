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
