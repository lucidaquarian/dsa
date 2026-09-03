import { describe, expect, it } from 'vitest';
import { applyHashEvent, createHashSnapshot, locate } from '@/engine/reducers/hash';
import { deepFreeze } from '@/engine/snapshot';
import { HashTracer } from '@/engine/tracer';

const chain = () => deepFreeze(createHashSnapshot(5, 'chaining'));
const open = () => deepFreeze(createHashSnapshot(5, 'open'));

describe('createHashSnapshot', () => {
  it('builds empty buckets and rejects bad capacities', () => {
    const s = createHashSnapshot(3);
    expect(s.mode).toBe('chaining');
    expect(s.buckets).toEqual([[], [], []]);
    expect(s.tombstones).toEqual([false, false, false]);
    expect(s.size).toBe(0);
    expect(() => createHashSnapshot(0)).toThrow(RangeError);
    expect(() => createHashSnapshot(2.5)).toThrow(RangeError);
  });
});

describe('applyHashEvent: chaining', () => {
  it('appends to chains, updates values, removes, and tracks size', () => {
    let s = applyHashEvent(chain(), { type: 'insert', slot: 1, key: 'a', value: 1 });
    s = applyHashEvent(s, { type: 'insert', slot: 1, key: 'b' });
    s = applyHashEvent(s, { type: 'insert', slot: 4, key: 'c', value: 'x' });
    expect(s.buckets[1]).toEqual([
      { key: 'a', value: 1 },
      { key: 'b', value: null },
    ]);
    expect(s.size).toBe(3);
    expect(locate(s, 'c')).toEqual({ slot: 4, index: 0 });
    expect(locate(s, 'zz')).toBeNull();
    s = applyHashEvent(s, { type: 'setValue', slot: 1, key: 'b', value: 2 });
    expect(s.buckets[1]?.[1]).toEqual({ key: 'b', value: 2 });
    s = applyHashEvent(s, { type: 'highlightEntry', keys: ['a', 'b'], style: 'found' });
    s = applyHashEvent(s, { type: 'remove', slot: 1, key: 'a' });
    expect(s.buckets[1]).toEqual([{ key: 'b', value: 2 }]);
    expect(s.size).toBe(2);
    expect(s.tombstones[1]).toBe(false);
    expect(s.entryHighlights).toEqual([{ keys: ['b'], style: 'found' }]);
  });

  it('rejects duplicate keys, unknown keys, and bad slots', () => {
    const s = applyHashEvent(chain(), { type: 'insert', slot: 0, key: 'a' });
    expect(() => applyHashEvent(s, { type: 'insert', slot: 3, key: 'a' })).toThrow(RangeError);
    expect(() => applyHashEvent(s, { type: 'insert', slot: 5, key: 'b' })).toThrow(RangeError);
    expect(() => applyHashEvent(s, { type: 'remove', slot: 0, key: 'nope' })).toThrow(RangeError);
    expect(() => applyHashEvent(s, { type: 'setValue', slot: 1, key: 'a', value: 1 })).toThrow(
      RangeError,
    );
    expect(() => applyHashEvent(s, { type: 'probe', slots: [0, 9] })).toThrow(RangeError);
    expect(() => applyHashEvent(s, { type: 'pointer', name: 'p', slot: -1 })).toThrow(RangeError);
  });
});

describe('applyHashEvent: open addressing', () => {
  it('fills empty slots only, leaves tombstones on removal, and reuses them', () => {
    let s = applyHashEvent(open(), { type: 'insert', slot: 2, key: 'a' });
    expect(() => applyHashEvent(s, { type: 'insert', slot: 2, key: 'b' })).toThrow(RangeError);
    s = applyHashEvent(s, { type: 'remove', slot: 2, key: 'a' });
    expect(s.buckets[2]).toEqual([]);
    expect(s.tombstones[2]).toBe(true);
    expect(s.size).toBe(0);
    s = applyHashEvent(s, { type: 'insert', slot: 2, key: 'b' });
    expect(s.tombstones[2]).toBe(false);
    expect(s.buckets[2]).toEqual([{ key: 'b', value: null }]);
  });
});

describe('applyHashEvent: highlights, pointers, resize, clear', () => {
  it('replaces highlight groups by style and drops pointers by name', () => {
    let s = applyHashEvent(chain(), { type: 'highlightSlot', slots: [0, 1], style: 'active' });
    s = applyHashEvent(s, { type: 'highlightSlot', slots: [2], style: 'active' });
    s = applyHashEvent(s, { type: 'highlightSlot', slots: [3], style: 'found' });
    expect(s.highlights).toEqual([
      { slots: [2], style: 'active' },
      { slots: [3], style: 'found' },
    ]);
    s = applyHashEvent(s, { type: 'pointer', name: 'h', slot: 4 });
    s = applyHashEvent(s, { type: 'pointer', name: 'i', slot: 0 });
    s = applyHashEvent(s, { type: 'pointer', name: 'h', slot: null });
    expect(s.pointers).toEqual({ i: 0 });
    s = applyHashEvent(s, { type: 'probe', slots: [0, 1] });
    s = applyHashEvent(s, { type: 'note', text: 'hi' });
    expect(s.pointers).toEqual({ i: 0 });
    s = applyHashEvent(s, { type: 'clear' });
    expect(s.highlights).toEqual([]);
    expect(s.pointers).toEqual({});
  });

  it('resize yields an empty table of the new capacity in the same mode, keeping auxiliary panels', () => {
    let s = applyHashEvent(open(), { type: 'insert', slot: 1, key: 'a' });
    s = applyHashEvent(s, { type: 'auxiliary', name: 'load', kind: 'map', state: { load: 0.2 } });
    s = applyHashEvent(s, { type: 'resize', capacity: 11 });
    expect(s.capacity).toBe(11);
    expect(s.mode).toBe('open');
    expect(s.size).toBe(0);
    expect(s.buckets.every((b) => b.length === 0)).toBe(true);
    expect(s.auxiliary.load?.state).toEqual({ load: 0.2 });
  });

  it('never mutates a frozen input', () => {
    const s = chain();
    expect(() => applyHashEvent(s, { type: 'insert', slot: 0, key: 'a' })).not.toThrow();
    expect(s.buckets[0]).toEqual([]);
    expect(s.size).toBe(0);
  });
});

describe('HashTracer', () => {
  it('reads structure and records events', () => {
    const t = HashTracer.empty(4, 'open');
    t.line(1).say('place').insert(1, 'k', 7);
    t.probe([1, 2]);
    t.remove(1, 'k');
    expect(t.isTombstone(1)).toBe(true);
    t.insert(2, 'j');
    expect(t.find('j')).toEqual({ slot: 2, index: 0 });
    expect(t.entries()).toEqual([{ slot: 2, entry: { key: 'j', value: null } }]);
    expect(t.capacity).toBe(4);
    expect(t.size).toBe(1);
    expect(t.mode).toBe('open');
    expect(() => t.bucket(9)).toThrow(RangeError);
    t.setValue(2, 'j', 'v');
    t.highlightSlot([2], 'found');
    t.highlightEntry(['j'], 'active');
    t.pointer('i', 2);
    t.auxiliary('load', 'map', { load: 0.25 });
    t.note('done');
    t.clear();
    t.resize(8);
    const trace = t.finish();
    expect(trace.structure).toBe('hash');
    expect(trace.events[0]).toMatchObject({ type: 'insert', line: 1, message: 'place' });
    expect(trace.snapshots[trace.snapshots.length - 1]?.capacity).toBe(8);
  });
});

describe('applyHashEvent: review follow-ups', () => {
  it('open-mode removal prunes entry highlights but keeps slot highlights', () => {
    let s = applyHashEvent(open(), { type: 'insert', slot: 1, key: 'a' });
    s = applyHashEvent(s, { type: 'highlightEntry', keys: ['a'], style: 'found' });
    s = applyHashEvent(s, { type: 'highlightSlot', slots: [1], style: 'active' });
    s = applyHashEvent(s, { type: 'remove', slot: 1, key: 'a' });
    expect(s.entryHighlights).toEqual([]);
    expect(s.highlights).toEqual([{ slots: [1], style: 'active' }]);
    expect(s.tombstones[1]).toBe(true);
  });

  it('resize drops pointers and highlights, and clear keeps auxiliary panels', () => {
    let s = applyHashEvent(chain(), { type: 'insert', slot: 2, key: 'k' });
    s = applyHashEvent(s, { type: 'pointer', name: 'h', slot: 2 });
    s = applyHashEvent(s, { type: 'highlightSlot', slots: [2], style: 'found' });
    s = applyHashEvent(s, { type: 'highlightEntry', keys: ['k'], style: 'found' });
    s = applyHashEvent(s, { type: 'auxiliary', name: 'load', kind: 'map', state: { load: 1 } });
    const cleared = applyHashEvent(s, { type: 'clear' });
    expect(cleared.auxiliary.load?.state).toEqual({ load: 1 });
    expect(cleared.buckets[2]).toEqual([{ key: 'k', value: null }]);
    const resized = applyHashEvent(s, { type: 'resize', capacity: 9 });
    expect(resized.pointers).toEqual({});
    expect(resized.highlights).toEqual([]);
    expect(resized.entryHighlights).toEqual([]);
    expect(resized.auxiliary.load?.state).toEqual({ load: 1 });
  });
});
