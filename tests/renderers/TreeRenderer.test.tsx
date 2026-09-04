import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { applyTreeEvent, buildBst } from '@/engine/reducers/tree';
import { TreeRenderer } from '@/renderers/TreeRenderer';

describe('TreeRenderer', () => {
  it('renders nodes, edges, pointers, meta, null slots, and a detached node', () => {
    let s = buildBst([8, 3, 10, 6], { showNullSlots: true });
    s = applyTreeEvent(s, { type: 'createNode', id: 'x', value: 1 });
    s = applyTreeEvent(s, { type: 'pointer', name: 'cur', id: 't1' });
    s = applyTreeEvent(s, { type: 'setNodeMeta', id: 't0', key: 'h', value: 3 });
    s = applyTreeEvent(s, { type: 'visit', id: 't0' });
    s = applyTreeEvent(s, { type: 'highlightNode', ids: ['t3'], style: 'found' });
    render(
      <TreeRenderer
        snapshot={s}
        event={{ type: 'setChild', parent: 't1', side: 'right', child: 't3' }}
        width={600}
        height={400}
      />,
    );
    const nodes = screen.getAllByTestId('node');
    expect(nodes).toHaveLength(5);
    const byId: Record<string, string | undefined> = {};
    for (const n of nodes) byId[n.dataset.nodeId ?? ''] = n.dataset.state;
    expect(byId).toEqual({
      t0: 'visited',
      t1: 'default',
      t2: 'default',
      t3: 'found',
      x: 'default',
    });
    expect(screen.getAllByTestId('edge')).toHaveLength(3);
    expect(screen.getByTestId('pointer')).toHaveTextContent('cur');
    expect(screen.getByTestId('meta')).toHaveTextContent('h=3');
    expect(screen.getAllByTestId('null-slot').length).toBeGreaterThan(0);
    expect(screen.getByText('detached')).toBeInTheDocument();
  });

  it('draws a detached subtree with its own edges, not as loose nodes', () => {
    // A page that builds a tree bottom-up holds finished subtrees off to one side. Drawing
    // their nodes without their edges would hide the structure the page has just built.
    let s = buildBst([5]);
    for (const id of ['a', 'b', 'c']) s = applyTreeEvent(s, { type: 'createNode', id, value: id });
    s = applyTreeEvent(s, { type: 'setChild', parent: 'a', side: 'left', child: 'b' });
    s = applyTreeEvent(s, { type: 'setChild', parent: 'a', side: 'right', child: 'c' });
    render(<TreeRenderer snapshot={s} event={null} width={600} height={400} />);
    expect(screen.getAllByTestId('node')).toHaveLength(4);
    const edges = screen.getAllByTestId('edge');
    expect(edges).toHaveLength(2);
    const boxes = edges.map((e) => ({
      x1: Number(e.getAttribute('x1')),
      y1: Number(e.getAttribute('y1')),
    }));
    // Both edges start at the detached root, so they share a point.
    expect(boxes[0]?.x1).toBe(boxes[1]?.x1);
    expect(boxes[0]?.y1).toBe(boxes[1]?.y1);
  });

  it('handles an empty tree', () => {
    render(<TreeRenderer snapshot={buildBst([])} event={null} width={100} height={100} />);
    expect(screen.getByText('Empty tree')).toBeInTheDocument();
  });
});
