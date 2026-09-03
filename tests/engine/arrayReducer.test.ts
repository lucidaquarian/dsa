import { describe, expect, it } from 'vitest';
import { applyArrayEvent, createArraySnapshot } from '@/engine/reducers/array';
import { deepFreeze } from '@/engine/snapshot';
import type { ArrayEvent } from '@/engine/trace';

const base = () => deepFreeze(createArraySnapshot([5, 3, 8]));

describe('applyArrayEvent', () => {
  it('creates elements with stable ids', () => {
    expect(base().elements).toEqual([
      { id: 'e0', value: 5 },
      { id: 'e1', value: 3 },
      { id: 'e2', value: 8 },
    ]);
  });

  it('swap moves element identities', () => {
    const s = applyArrayEvent(base(), { type: 'swap', indices: [0, 2] });
    expect(s.elements.map((e) => e.id)).toEqual(['e2', 'e1', 'e0']);
    expect(s.elements.map((e) => e.value)).toEqual([8, 3, 5]);
  });

  it('swap of an index with itself is a no-op', () => {
    const s = base();
    expect(applyArrayEvent(s, { type: 'swap', indices: [1, 1] })).toBe(s);
  });

  it('set keeps the element id and changes the value', () => {
    const s = applyArrayEvent(base(), { type: 'set', index: 1, value: 42 });
    expect(s.elements[1]).toEqual({ id: 'e1', value: 42 });
  });

  it('compare leaves state unchanged but validates indices', () => {
    const s = base();
    expect(applyArrayEvent(s, { type: 'compare', indices: [0, 1] })).toBe(s);
    expect(() => applyArrayEvent(s, { type: 'compare', indices: [0, 3] })).toThrow(RangeError);
  });

  it('highlight replaces highlights of the same style only', () => {
    let s = applyArrayEvent(base(), { type: 'highlight', indices: [0], style: 'active' });
    s = applyArrayEvent(s, { type: 'highlight', indices: [1], style: 'found' });
    s = applyArrayEvent(s, { type: 'highlight', indices: [2], style: 'active' });
    expect(s.highlights).toEqual([
      { indices: [1], style: 'found' },
      { indices: [2], style: 'active' },
    ]);
  });

  it('markSorted accumulates a sorted unique index list', () => {
    let s = applyArrayEvent(base(), { type: 'markSorted', indices: [2] });
    s = applyArrayEvent(s, { type: 'markSorted', indices: [0, 2] });
    expect(s.sorted).toEqual([0, 2]);
  });

  it('pointer sets and clears by name', () => {
    let s = applyArrayEvent(base(), { type: 'pointer', name: 'i', index: 1 });
    expect(s.pointers).toEqual({ i: 1 });
    s = applyArrayEvent(s, { type: 'pointer', name: 'i', index: null });
    expect(s.pointers).toEqual({});
  });

  it('range stores an inclusive span and rejects inverted spans', () => {
    const s = applyArrayEvent(base(), { type: 'range', name: 'lo..hi', from: 0, to: 2 });
    expect(s.ranges).toEqual({ 'lo..hi': [0, 2] });
    expect(() => applyArrayEvent(s, { type: 'range', name: 'x', from: 2, to: 0 })).toThrow(
      RangeError,
    );
  });

  it('aux copies the buffer and can be cleared', () => {
    const values = [1, 2];
    let s = applyArrayEvent(base(), { type: 'aux', values });
    expect(s.aux).toEqual([1, 2]);
    expect(s.aux).not.toBe(values);
    s = applyArrayEvent(s, { type: 'aux', values: null });
    expect(s.aux).toBeNull();
  });

  it('auxiliary stores named side structures', () => {
    const s = applyArrayEvent(base(), {
      type: 'auxiliary',
      name: 'stack',
      kind: 'stack',
      state: [1, 2],
    });
    expect(s.auxiliary).toEqual({ stack: { kind: 'stack', state: [1, 2] } });
  });

  it('clear removes highlights, ranges, and pointers but keeps sorted marks', () => {
    let s = applyArrayEvent(base(), { type: 'markSorted', indices: [2] });
    s = applyArrayEvent(s, { type: 'pointer', name: 'i', index: 0 });
    s = applyArrayEvent(s, { type: 'range', name: 'r', from: 0, to: 1 });
    s = applyArrayEvent(s, { type: 'highlight', indices: [0], style: 'active' });
    s = applyArrayEvent(s, { type: 'clear' });
    expect(s.sorted).toEqual([2]);
    expect(s.pointers).toEqual({});
    expect(s.ranges).toEqual({});
    expect(s.highlights).toEqual([]);
  });

  it('never mutates its input (input is frozen)', () => {
    const s = base();
    const events: ArrayEvent[] = [
      { type: 'swap', indices: [0, 1] },
      { type: 'set', index: 0, value: 1 },
      { type: 'markSorted', indices: [0] },
      { type: 'pointer', name: 'p', index: 0 },
      { type: 'range', name: 'r', from: 0, to: 1 },
      { type: 'highlight', indices: [0], style: 'active' },
      { type: 'aux', values: [1] },
      { type: 'clear' },
    ];
    for (const ev of events) expect(() => applyArrayEvent(s, ev)).not.toThrow();
    expect(s).toEqual(createArraySnapshot([5, 3, 8]));
  });
});

describe('string mode', () => {
  it('creates chars mode, manages the pattern window, and validates window highlights', () => {
    const base = deepFreeze(createArraySnapshot([97, 98, 99], { mode: 'chars' }));
    expect(base.mode).toBe('chars');
    expect(base.window).toBeNull();
    let s = applyArrayEvent(base, { type: 'window', values: [97, 98], offset: 1 });
    expect(s.window).toEqual({ values: [97, 98], offset: 1 });
    s = applyArrayEvent(s, { type: 'highlightWindow', indices: [0], style: 'compare' });
    s = applyArrayEvent(s, { type: 'highlightWindow', indices: [1], style: 'compare' });
    s = applyArrayEvent(s, { type: 'highlightWindow', indices: [1], style: 'error' });
    expect(s.windowHighlights).toEqual([
      { indices: [1], style: 'compare' },
      { indices: [1], style: 'error' },
    ]);
    expect(() =>
      applyArrayEvent(s, { type: 'highlightWindow', indices: [2], style: 'found' }),
    ).toThrow(RangeError);
    expect(() => applyArrayEvent(s, { type: 'window', values: [1], offset: 0.5 })).toThrow(
      RangeError,
    );
    const cleared = applyArrayEvent(s, { type: 'clear' });
    expect(cleared.windowHighlights).toEqual([]);
    expect(cleared.window).toEqual({ values: [97, 98], offset: 1 });
    const hidden = applyArrayEvent(s, { type: 'window', values: null, offset: 0 });
    expect(hidden.window).toBeNull();
    expect(hidden.windowHighlights).toEqual([]);
    expect(() =>
      applyArrayEvent(hidden, { type: 'highlightWindow', indices: [0], style: 'found' }),
    ).toThrow(RangeError);
    expect(createArraySnapshot([1]).mode).toBe('bars');
  });
});
