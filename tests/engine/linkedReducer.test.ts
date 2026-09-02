import { describe, expect, it } from 'vitest';
import { applyLinkedEvent, chainFrom, createLinkedSnapshot } from '@/engine/reducers/linked';
import { deepFreeze } from '@/engine/snapshot';
import { LinkedTracer } from '@/engine/tracer';

const base = () => deepFreeze(createLinkedSnapshot([5, 3, 8]));

describe('createLinkedSnapshot', () => {
  it('builds a chain with head and tail pointers', () => {
    const s = base();
    expect(chainFrom(s, s.pointers.head)).toEqual(['n0', 'n1', 'n2']);
    expect(s.pointers).toEqual({ head: 'n0', tail: 'n2' });
    expect(s.next).toEqual({ n0: 'n1', n1: 'n2', n2: null });
  });

  it('uses mode-specific root pointers and circular links', () => {
    expect(createLinkedSnapshot([1], { mode: 'stack' }).pointers).toEqual({ top: 'n0' });
    expect(createLinkedSnapshot([1, 2], { mode: 'queue' }).pointers).toEqual({
      front: 'n0',
      rear: 'n1',
    });
    const c = createLinkedSnapshot([1, 2], { circular: true });
    expect(c.next.n1).toBe('n0');
    expect(chainFrom(c, 'n0')).toEqual(['n0', 'n1']);
    expect(createLinkedSnapshot([]).pointers).toEqual({});
  });
});

describe('applyLinkedEvent', () => {
  it('createNode adds a detached node and rejects duplicates', () => {
    const s = applyLinkedEvent(base(), { type: 'createNode', id: 'x', value: 9 });
    expect(s.nodes.x).toEqual({ id: 'x', value: 9 });
    expect(s.next.x).toBeNull();
    expect(chainFrom(s, s.pointers.head)).toEqual(['n0', 'n1', 'n2']);
    expect(() => applyLinkedEvent(s, { type: 'createNode', id: 'x', value: 1 })).toThrow(
      RangeError,
    );
  });

  it('link rewires successors and validates ids', () => {
    let s = applyLinkedEvent(base(), { type: 'createNode', id: 'x', value: 9 });
    s = applyLinkedEvent(s, { type: 'link', from: 'x', to: 'n1' });
    s = applyLinkedEvent(s, { type: 'link', from: 'n0', to: 'x' });
    expect(chainFrom(s, 'n0')).toEqual(['n0', 'x', 'n1', 'n2']);
    s = applyLinkedEvent(s, { type: 'link', from: 'n2', to: null });
    expect(s.next.n2).toBeNull();
    expect(() => applyLinkedEvent(s, { type: 'link', from: 'nope', to: null })).toThrow(RangeError);
  });

  it('deleteNode removes the node, dangling links, pointers, and highlights', () => {
    let s = applyLinkedEvent(base(), { type: 'pointer', name: 'cur', id: 'n1' });
    s = applyLinkedEvent(s, { type: 'visit', id: 'n1' });
    s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['n1', 'n2'], style: 'active' });
    s = applyLinkedEvent(s, { type: 'highlightEdge', edges: [['n0', 'n1']], style: 'path' });
    s = applyLinkedEvent(s, { type: 'deleteNode', id: 'n1' });
    expect(Object.keys(s.nodes)).toEqual(['n0', 'n2']);
    expect(s.next).toEqual({ n0: null, n2: null });
    expect(s.pointers).toEqual({ head: 'n0', tail: 'n2' });
    expect(s.visited).toEqual([]);
    expect(s.highlights).toEqual([{ ids: ['n2'], style: 'active' }]);
    expect(s.edgeHighlights).toEqual([]);
  });

  it('visit accumulates once per node; highlights replace per style', () => {
    let s = applyLinkedEvent(base(), { type: 'visit', id: 'n0' });
    s = applyLinkedEvent(s, { type: 'visit', id: 'n0' });
    expect(s.visited).toEqual(['n0']);
    s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['n0'], style: 'compare' });
    s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['n1'], style: 'compare' });
    expect(s.highlights).toEqual([{ ids: ['n1'], style: 'compare' }]);
  });

  it('setNodeValue and pointer set/clear', () => {
    let s = applyLinkedEvent(base(), { type: 'setNodeValue', id: 'n0', value: 'x' });
    expect(s.nodes.n0?.value).toBe('x');
    s = applyLinkedEvent(s, { type: 'pointer', name: 'cur', id: 'n2' });
    expect(s.pointers.cur).toBe('n2');
    s = applyLinkedEvent(s, { type: 'pointer', name: 'cur', id: null });
    expect(s.pointers.cur).toBeUndefined();
    expect(() => applyLinkedEvent(s, { type: 'pointer', name: 'p', id: 'zz' })).toThrow(RangeError);
  });

  it('clear drops highlights and visited but keeps pointers and links', () => {
    let s = applyLinkedEvent(base(), { type: 'visit', id: 'n0' });
    s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['n0'], style: 'active' });
    s = applyLinkedEvent(s, { type: 'clear' });
    expect(s.visited).toEqual([]);
    expect(s.highlights).toEqual([]);
    expect(s.pointers.head).toBe('n0');
    expect(s.next.n0).toBe('n1');
  });

  it('layout fixes render order and is pruned on delete', () => {
    let s = applyLinkedEvent(base(), { type: 'layout', ids: ['n2', 'n0', 'n1'] });
    expect(s.layout).toEqual(['n2', 'n0', 'n1']);
    s = applyLinkedEvent(s, { type: 'deleteNode', id: 'n0' });
    expect(s.layout).toEqual(['n2', 'n1']);
    s = applyLinkedEvent(s, { type: 'layout', ids: null });
    expect(s.layout).toBeNull();
    expect(() => applyLinkedEvent(s, { type: 'layout', ids: ['zz'] })).toThrow(RangeError);
  });

  it('never mutates a frozen input', () => {
    const s = base();
    applyLinkedEvent(s, { type: 'createNode', id: 'x', value: 1 });
    applyLinkedEvent(s, { type: 'link', from: 'n0', to: null });
    applyLinkedEvent(s, { type: 'deleteNode', id: 'n1' });
    expect(s).toEqual(createLinkedSnapshot([5, 3, 8]));
  });
});

describe('LinkedTracer', () => {
  it('creates nodes with generated ids and reads the chain', () => {
    const t = LinkedTracer.fromValues([1, 2]);
    const id = t.createNode(3);
    expect(id).toBe('n2');
    t.link('n1', id);
    t.pointer('tail', id);
    expect(t.chain()).toEqual(['n0', 'n1', 'n2']);
    expect(t.values()).toEqual([1, 2, 3]);
    expect(t.at('tail')).toBe('n2');
    expect(t.nextOf('n2')).toBeNull();
    expect(t.size()).toBe(3);
    const trace = t.finish();
    expect(trace.structure).toBe('linked');
    expect(trace.events).toHaveLength(3);
  });

  it('exposes the root pointer per mode', () => {
    expect(LinkedTracer.fromValues([1], { mode: 'stack' }).rootPointer).toBe('top');
    expect(LinkedTracer.fromValues([1], { mode: 'queue' }).rootPointer).toBe('front');
    expect(LinkedTracer.fromValues([1]).rootPointer).toBe('head');
  });
});
