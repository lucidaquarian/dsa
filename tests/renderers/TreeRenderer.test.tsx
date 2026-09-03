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

  it('handles an empty tree', () => {
    render(<TreeRenderer snapshot={buildBst([])} event={null} width={100} height={100} />);
    expect(screen.getByText('Empty tree')).toBeInTheDocument();
  });
});
