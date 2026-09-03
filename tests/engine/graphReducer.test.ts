import { describe, expect, it } from 'vitest';
import {
  applyGraphEvent,
  createGraphSnapshot,
  edgeBetween,
  neighbors,
  nodeIds,
} from '@/engine/reducers/graph';
import { deepFreeze } from '@/engine/snapshot';
import { GraphTracer } from '@/engine/tracer';

const spec = {
  directed: false,
  weighted: true,
  nodes: [{ id: 'a' }, { id: 'b', label: 'Bee' }, { id: 'c' }],
  edges: [
    { from: 'a', to: 'b', weight: 2 },
    { from: 'b', to: 'c', weight: 5 },
  ],
};
const base = () => deepFreeze(createGraphSnapshot(spec));

describe('createGraphSnapshot and helpers', () => {
  it('builds nodes, labels, edges with ids, and answers adjacency both ways when undirected', () => {
    const s = base();
    expect(nodeIds(s)).toEqual(['a', 'b', 'c']);
    expect(s.nodes.b?.label).toBe('Bee');
    expect(s.edges.e0).toEqual({ id: 'e0', from: 'a', to: 'b', weight: 2 });
    expect(neighbors(s, 'b')).toEqual([
      { edgeId: 'e0', to: 'a', weight: 2 },
      { edgeId: 'e1', to: 'c', weight: 5 },
    ]);
    expect(edgeBetween(s, 'c', 'b')?.id).toBe('e1');
    expect(edgeBetween(s, 'a', 'c')).toBeNull();
    expect(() => createGraphSnapshot({ ...spec, edges: [{ from: 'a', to: 'zz' }] })).toThrow(
      RangeError,
    );
    expect(() => createGraphSnapshot({ ...spec, nodes: [{ id: 'a' }, { id: 'a' }] })).toThrow(
      RangeError,
    );
  });

  it('respects direction and drops weights on unweighted graphs', () => {
    const d = createGraphSnapshot({ ...spec, directed: true, weighted: false });
    expect(neighbors(d, 'b')).toEqual([{ edgeId: 'e1', to: 'c', weight: null }]);
    expect(edgeBetween(d, 'b', 'a')).toBeNull();
  });
});

describe('applyGraphEvent', () => {
  it('adds and removes nodes and edges, cleaning up references', () => {
    let s = applyGraphEvent(base(), { type: 'addNode', id: 'd', label: 'D' });
    s = applyGraphEvent(s, { type: 'addEdge', id: 'x', from: 'c', to: 'd', weight: 7 });
    s = applyGraphEvent(s, { type: 'highlightEdge', ids: ['x', 'e1'], style: 'path' });
    s = applyGraphEvent(s, { type: 'pointer', name: 'cur', id: 'd' });
    s = applyGraphEvent(s, { type: 'removeNode', id: 'd' });
    expect(s.nodes.d).toBeUndefined();
    expect(s.edges.x).toBeUndefined();
    expect(s.edgeHighlights).toEqual([{ ids: ['e1'], style: 'path' }]);
    expect(s.pointers).toEqual({});
    s = applyGraphEvent(s, { type: 'removeEdge', id: 'e1' });
    expect(s.edgeHighlights).toEqual([]);
    expect(() => applyGraphEvent(s, { type: 'addEdge', id: 'e0', from: 'a', to: 'b' })).toThrow(
      RangeError,
    );
    expect(() => applyGraphEvent(s, { type: 'removeEdge', id: 'nope' })).toThrow(RangeError);
  });

  it('removeNode also drops the node from visited and node highlights', () => {
    let s = applyGraphEvent(base(), { type: 'visit', id: 'c' });
    s = applyGraphEvent(s, { type: 'visit', id: 'a' });
    s = applyGraphEvent(s, { type: 'highlightNode', ids: ['a', 'c'], style: 'found' });
    s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'c', key: 'd', value: 3 });
    s = applyGraphEvent(s, { type: 'removeNode', id: 'c' });
    expect(s.visited).toEqual(['a']);
    expect(s.highlights).toEqual([{ ids: ['a'], style: 'found' }]);
    expect(s.nodes.c).toBeUndefined();
    expect(s.edges.e1).toBeUndefined();
  });

  it('weights, visits, highlights, meta, pointers, and clear', () => {
    let s = applyGraphEvent(base(), { type: 'setEdgeWeight', id: 'e0', weight: 9 });
    expect(s.edges.e0?.weight).toBe(9);
    s = applyGraphEvent(s, { type: 'visit', id: 'a' });
    s = applyGraphEvent(s, { type: 'visit', id: 'a' });
    expect(s.visited).toEqual(['a']);
    s = applyGraphEvent(s, { type: 'highlightNode', ids: ['a'], style: 'active' });
    s = applyGraphEvent(s, { type: 'highlightNode', ids: ['b'], style: 'active' });
    expect(s.highlights).toEqual([{ ids: ['b'], style: 'active' }]);
    s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'a', key: 'd', value: 0 });
    expect(s.nodes.a?.meta).toEqual({ d: 0 });
    s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'a', key: 'd', value: null });
    expect(s.nodes.a?.meta).toEqual({});
    s = applyGraphEvent(s, { type: 'pointer', name: 'u', id: 'c' });
    s = applyGraphEvent(s, { type: 'clear' });
    expect(s.visited).toEqual([]);
    expect(s.highlights).toEqual([]);
    expect(s.pointers).toEqual({ u: 'c' });
    expect(() => applyGraphEvent(s, { type: 'visit', id: 'zz' })).toThrow(RangeError);
  });

  it('never mutates a frozen input', () => {
    const s = base();
    applyGraphEvent(s, { type: 'removeNode', id: 'b' });
    applyGraphEvent(s, { type: 'setEdgeWeight', id: 'e0', weight: 1 });
    expect(s).toEqual(createGraphSnapshot(spec));
  });
});

describe('GraphTracer', () => {
  it('reads structure and records events', () => {
    const t = GraphTracer.fromSpec(spec);
    expect(t.ids()).toEqual(['a', 'b', 'c']);
    expect(t.label('b')).toBe('Bee');
    expect(t.neighbors('a')).toEqual([{ edgeId: 'e0', to: 'b', weight: 2 }]);
    expect(t.weight('e1')).toBe(5);
    expect(t.edgeBetween('c', 'b')).toBe('e1');
    t.visit('a');
    t.highlightEdge(['e0'], 'path');
    t.setNodeMeta('b', 'dist', 2);
    expect(t.finish().events).toHaveLength(3);
  });
});
