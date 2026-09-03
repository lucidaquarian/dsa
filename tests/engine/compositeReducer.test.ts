import { describe, expect, it } from 'vitest';
import { applyArrayEvent, createArraySnapshot } from '@/engine/reducers/array';
import {
  applyCompositeEvent,
  createCompositeSnapshot,
  panelEventFor,
} from '@/engine/reducers/composite';
import { buildBst } from '@/engine/reducers/tree';
import { deepFreeze } from '@/engine/snapshot';
import { CompositeTracer } from '@/engine/tracer';

const base = () =>
  deepFreeze(
    createCompositeSnapshot(
      [
        { name: 'arr', kind: 'array', title: 'Array', state: createArraySnapshot([3, 1]) },
        { name: 'tree', kind: 'tree', title: 'Tree', state: buildBst([3, 1]) },
      ],
      { weights: [1, 2] },
    ),
  );

describe('array append and removeLast', () => {
  it('append gives fresh ids and removeLast prunes state at that index', () => {
    let s = applyArrayEvent(createArraySnapshot([1, 2]), { type: 'append', value: 9 });
    expect(s.elements.map((e) => e.id)).toEqual(['e0', 'e1', 'e2']);
    s = applyArrayEvent(s, { type: 'removeLast' });
    s = applyArrayEvent(s, { type: 'append', value: 7 });
    expect(s.elements.map((e) => e.id)).toEqual(['e0', 'e1', 'e3']);
    s = applyArrayEvent(s, { type: 'pointer', name: 'p', index: 2 });
    s = applyArrayEvent(s, { type: 'markSorted', indices: [2] });
    s = applyArrayEvent(s, { type: 'range', name: 'r', from: 1, to: 2 });
    s = applyArrayEvent(s, { type: 'removeLast' });
    expect(s.elements).toHaveLength(2);
    expect(s.pointers).toEqual({});
    expect(s.sorted).toEqual([]);
    expect(s.ranges).toEqual({});
    expect(() => applyArrayEvent(createArraySnapshot([]), { type: 'removeLast' })).toThrow(
      RangeError,
    );
  });
});

describe('applyCompositeEvent', () => {
  it('routes a batch of panel events and keeps other panels untouched', () => {
    const s = applyCompositeEvent(base(), {
      type: 'panels',
      events: [
        { name: 'arr', kind: 'array', event: { type: 'swap', indices: [0, 1] } },
        { name: 'tree', kind: 'tree', event: { type: 'setNodeValue', id: 't0', value: 1 } },
        { name: 'tree', kind: 'tree', event: { type: 'setNodeValue', id: 't1', value: 3 } },
      ],
    });
    const arr = s.panels[0];
    const tree = s.panels[1];
    if (arr?.kind !== 'array' || tree?.kind !== 'tree') throw new Error('panel kinds');
    expect(arr.state.elements.map((e) => e.value)).toEqual([1, 3]);
    expect(tree.state.nodes.t0?.value).toBe(1);
    expect(tree.state.nodes.t1?.value).toBe(3);
  });

  it('rejects unknown panels, kind mismatches, duplicate names, and bad weights', () => {
    expect(() =>
      applyCompositeEvent(base(), {
        type: 'panels',
        events: [{ name: 'nope', kind: 'array', event: { type: 'clear' } }],
      }),
    ).toThrow(RangeError);
    expect(() =>
      applyCompositeEvent(base(), {
        type: 'panels',
        events: [{ name: 'arr', kind: 'tree', event: { type: 'clear' } }],
      }),
    ).toThrow(RangeError);
    const p = base().panels[0];
    if (!p) throw new Error('panel');
    expect(() => createCompositeSnapshot([p, p])).toThrow(RangeError);
    expect(() => createCompositeSnapshot([p], { weights: [1, 2] })).toThrow(RangeError);
    expect(() => createCompositeSnapshot([p], { weights: [0] })).toThrow(RangeError);
    expect(() => createCompositeSnapshot([p], { weights: [Number.NaN] })).toThrow(RangeError);
  });

  it('panelEventFor picks the sub-event by name', () => {
    const ev = {
      type: 'panels' as const,
      events: [{ name: 'arr', kind: 'array' as const, event: { type: 'clear' as const } }],
    };
    expect(panelEventFor(ev, 'arr')?.name).toBe('arr');
    expect(panelEventFor(ev, 'tree')).toBeNull();
    expect(panelEventFor(null, 'arr')).toBeNull();
    expect(panelEventFor({ type: 'note', text: 'x' }, 'arr')).toBeNull();
  });

  it('never mutates a frozen input', () => {
    const s = base();
    applyCompositeEvent(s, {
      type: 'panels',
      events: [{ name: 'arr', kind: 'array', event: { type: 'swap', indices: [0, 1] } }],
    });
    expect(s.panels[0]?.kind === 'array' && s.panels[0].state.elements.map((e) => e.value)).toEqual(
      [3, 1],
    );
  });
});

describe('CompositeTracer', () => {
  it('reads typed panel state and records batched steps', () => {
    const t = CompositeTracer.of([
      { name: 'arr', kind: 'array', title: 'Array', state: createArraySnapshot([5, 2]) },
      { name: 'tree', kind: 'tree', title: 'Tree', state: buildBst([5, 2]) },
    ]);
    t.line(1)
      .say('swap')
      .panels(
        { name: 'arr', kind: 'array', event: { type: 'swap', indices: [0, 1] } },
        { name: 'tree', kind: 'tree', event: { type: 'setNodeValue', id: 't0', value: 2 } },
      );
    expect(t.panel('arr', 'array').elements.map((e) => e.value)).toEqual([2, 5]);
    expect(t.panel('tree', 'tree').nodes.t0?.value).toBe(2);
    expect(() => t.panel('arr', 'tree')).toThrow(RangeError);
    const trace = t.finish();
    expect(trace.events).toHaveLength(1);
    expect(trace.events[0]).toMatchObject({ line: 1, message: 'swap' });
  });
});
