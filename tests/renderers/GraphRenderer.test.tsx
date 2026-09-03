import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '@/algorithms/graphs/generate';
import { applyGraphEvent, createGraphSnapshot } from '@/engine/reducers/graph';
import { GraphRenderer } from '@/renderers/GraphRenderer';

describe('GraphRenderer', () => {
  it('renders nodes, edges, weights, pointers, meta, and states for a fixed-position preset', () => {
    const preset = PRESETS['classic-7'];
    if (!preset) throw new Error('preset');
    let s = createGraphSnapshot(preset);
    s = applyGraphEvent(s, { type: 'visit', id: 'n0' });
    s = applyGraphEvent(s, { type: 'highlightNode', ids: ['n3'], style: 'found' });
    s = applyGraphEvent(s, { type: 'highlightEdge', ids: ['e0'], style: 'path' });
    s = applyGraphEvent(s, { type: 'pointer', name: 'u', id: 'n1' });
    s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'n1', key: 'd', value: 4 });
    render(
      <GraphRenderer snapshot={s} event={{ type: 'visit', id: 'n2' }} width={600} height={400} />,
    );
    const nodes = screen.getAllByTestId('node');
    expect(nodes).toHaveLength(7);
    const byId: Record<string, string | undefined> = {};
    for (const n of nodes) byId[n.dataset.nodeId ?? ''] = n.dataset.state;
    expect(byId.n0).toBe('visited');
    expect(byId.n2).toBe('active');
    expect(byId.n3).toBe('found');
    expect(screen.getAllByTestId('edge')).toHaveLength(10);
    expect(
      screen.getAllByTestId('edge').find((e) => e.dataset.edgeId === 'e0')?.dataset.state,
    ).toBe('path');
    expect(screen.getAllByTestId('weight')).toHaveLength(10);
    expect(screen.getByTestId('pointer')).toHaveTextContent('u');
    expect(screen.getByTestId('meta')).toHaveTextContent('d=4');
  });

  it('draws antiparallel directed edges on separate lines with separate weight badges', () => {
    const s = createGraphSnapshot({
      directed: true,
      weighted: true,
      nodes: [
        { id: 'a', pos: { x: 0, y: 0.5 } },
        { id: 'b', pos: { x: 1, y: 0.5 } },
        { id: 'c', pos: { x: 0.5, y: 0 } },
      ],
      edges: [
        { from: 'a', to: 'b', weight: 1 },
        { from: 'b', to: 'a', weight: 2 },
        { from: 'a', to: 'c', weight: 3 },
      ],
    });
    render(<GraphRenderer snapshot={s} event={null} width={600} height={400} />);
    const badges = screen
      .getAllByTestId('weight')
      .map((w) => w.parentElement?.getAttribute('transform'));
    expect(new Set(badges).size).toBe(3);
    const edges = screen.getAllByTestId('edge');
    expect(edges.every((e) => e.querySelector('line')?.getAttribute('marker-end'))).toBe(true);
  });

  it('lays out graphs without positions deterministically and handles empty graphs', () => {
    const spec = {
      directed: true,
      weighted: false,
      nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      edges: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
      ],
    };
    const first = render(
      <GraphRenderer snapshot={createGraphSnapshot(spec)} event={null} width={400} height={300} />,
    );
    const html = first.container.innerHTML;
    first.unmount();
    const second = render(
      <GraphRenderer snapshot={createGraphSnapshot(spec)} event={null} width={400} height={300} />,
    );
    expect(second.container.innerHTML).toBe(html);
    expect(screen.getAllByTestId('node')).toHaveLength(3);
    second.unmount();
    render(
      <GraphRenderer
        snapshot={createGraphSnapshot({ directed: false, weighted: false, nodes: [], edges: [] })}
        event={null}
        width={100}
        height={100}
      />,
    );
    expect(screen.getByText('Empty graph')).toBeInTheDocument();
  });
});
