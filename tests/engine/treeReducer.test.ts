import { describe, expect, it } from 'vitest';
import {
  applyTreeEvent,
  buildBst,
  height,
  inorder,
  parentOf,
  reachable,
} from '@/engine/reducers/tree';
import { deepFreeze } from '@/engine/snapshot';
import { TreeTracer } from '@/engine/tracer';

const base = () => deepFreeze(buildBst([8, 3, 10, 1, 6]));

describe('buildBst', () => {
  it('builds a valid BST in insertion order with duplicates to the right', () => {
    const s = buildBst([5, 3, 8, 3]);
    expect(s.root).toBe('t0');
    expect(s.nodes.t0).toMatchObject({ left: 't1', right: 't2' });
    expect(s.nodes.t1).toMatchObject({ left: null, right: 't3' });
    expect(inorder(s)).toEqual([3, 3, 5, 8]);
    expect(height(s, s.root)).toBe(3);
    expect(buildBst([]).root).toBeNull();
  });
});

describe('applyTreeEvent', () => {
  it('createNode adds a detached node; setRoot and setChild attach it', () => {
    let s = applyTreeEvent(base(), { type: 'createNode', id: 'x', value: 7 });
    expect(reachable(s)).not.toContain('x');
    s = applyTreeEvent(s, { type: 'setChild', parent: 't4', side: 'right', child: 'x' });
    expect(reachable(s)).toContain('x');
    expect(parentOf(s, 'x')).toEqual({ parent: 't4', side: 'right' });
    expect(inorder(s)).toEqual([1, 3, 6, 7, 8, 10]);
    expect(() => applyTreeEvent(s, { type: 'createNode', id: 'x', value: 1 })).toThrow(RangeError);
    expect(() =>
      applyTreeEvent(s, { type: 'setChild', parent: 'x', side: 'left', child: 'x' }),
    ).toThrow(RangeError);
    expect(() =>
      applyTreeEvent(s, { type: 'setChild', parent: 'zz', side: 'left', child: null }),
    ).toThrow(RangeError);
  });

  it('deleteNode removes the node and every reference to it', () => {
    let s = applyTreeEvent(base(), { type: 'pointer', name: 'cur', id: 't1' });
    s = applyTreeEvent(s, { type: 'highlightNode', ids: ['t1', 't2'], style: 'active' });
    s = applyTreeEvent(s, { type: 'deleteNode', id: 't1' });
    expect(s.nodes.t1).toBeUndefined();
    expect(s.nodes.t0?.left).toBeNull();
    expect(s.pointers).toEqual({});
    expect(s.highlights).toEqual([{ ids: ['t2'], style: 'active' }]);
    expect(reachable(s)).toEqual(['t0', 't2']);
    const rootless = applyTreeEvent(base(), { type: 'deleteNode', id: 't0' });
    expect(rootless.root).toBeNull();
  });

  it('setRoot, setNodeValue, setNodeMeta, pointer, visit, rotate marker', () => {
    let s = applyTreeEvent(base(), { type: 'setRoot', id: 't1' });
    expect(s.root).toBe('t1');
    s = applyTreeEvent(s, { type: 'setNodeValue', id: 't1', value: 4 });
    expect(s.nodes.t1?.value).toBe(4);
    s = applyTreeEvent(s, { type: 'setNodeMeta', id: 't1', key: 'bf', value: -1 });
    expect(s.nodes.t1?.meta).toEqual({ bf: -1 });
    s = applyTreeEvent(s, { type: 'setNodeMeta', id: 't1', key: 'bf', value: null });
    expect(s.nodes.t1?.meta).toEqual({});
    s = applyTreeEvent(s, { type: 'visit', id: 't1' });
    s = applyTreeEvent(s, { type: 'visit', id: 't1' });
    expect(s.visited).toEqual(['t1']);
    expect(applyTreeEvent(s, { type: 'rotate', pivot: 't1', direction: 'left' })).toBe(s);
    expect(() => applyTreeEvent(s, { type: 'rotate', pivot: 'zz', direction: 'left' })).toThrow(
      RangeError,
    );
  });

  it('clear drops highlights and visited but keeps structure and pointers', () => {
    let s = applyTreeEvent(base(), { type: 'pointer', name: 'p', id: 't0' });
    s = applyTreeEvent(s, { type: 'visit', id: 't0' });
    s = applyTreeEvent(s, { type: 'highlightEdge', edges: [['t0', 't1']], style: 'path' });
    s = applyTreeEvent(s, { type: 'clear' });
    expect(s.visited).toEqual([]);
    expect(s.edgeHighlights).toEqual([]);
    expect(s.pointers).toEqual({ p: 't0' });
    expect(inorder(s)).toEqual([1, 3, 6, 8, 10]);
  });

  it('height terminates on a cyclic snapshot', () => {
    const s = applyTreeEvent(buildBst([1, 2]), {
      type: 'setChild',
      parent: 't1',
      side: 'right',
      child: 't0',
    });
    expect(height(s, s.root)).toBe(2);
  });

  it('never mutates a frozen input', () => {
    const s = base();
    applyTreeEvent(s, { type: 'setChild', parent: 't0', side: 'left', child: null });
    applyTreeEvent(s, { type: 'deleteNode', id: 't1' });
    applyTreeEvent(s, { type: 'setNodeMeta', id: 't0', key: 'h', value: 3 });
    expect(s).toEqual(buildBst([8, 3, 10, 1, 6]));
  });
});

describe('TreeTracer', () => {
  it('reads structure and records events', () => {
    const t = TreeTracer.fromBst([5, 2, 9]);
    expect(t.root).toBe('t0');
    expect(t.left('t0')).toBe('t1');
    expect(t.value('t2')).toBe(9);
    expect(t.parentOf('t2')).toEqual({ parent: 't0', side: 'right' });
    expect(t.height(t.root)).toBe(2);
    const id = t.createNode(7);
    t.setChild('t2', 'left', id);
    expect(t.inorderValues()).toEqual([2, 5, 7, 9]);
    expect(t.ids()).toEqual(['t0', 't1', 't2', 't3']);
    expect(t.size()).toBe(4);
    const trace = t.finish();
    expect(trace.structure).toBe('tree');
    expect(trace.events).toHaveLength(2);
    expect(TreeTracer.empty().root).toBeNull();
  });
});
