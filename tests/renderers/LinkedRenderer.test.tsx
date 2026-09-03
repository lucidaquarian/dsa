import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { applyLinkedEvent, createLinkedSnapshot } from '@/engine/reducers/linked';
import { LinkedRenderer } from '@/renderers/LinkedRenderer';

describe('LinkedRenderer', () => {
  it('renders chain nodes, a detached node, pointers, arrows, and states', () => {
    let s = createLinkedSnapshot([1, 2, 3]);
    s = applyLinkedEvent(s, { type: 'createNode', id: 'x', value: 9 });
    s = applyLinkedEvent(s, { type: 'pointer', name: 'cur', id: 'n1' });
    s = applyLinkedEvent(s, { type: 'visit', id: 'n0' });
    s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['n2'], style: 'found' });
    const { container } = render(
      <LinkedRenderer
        snapshot={s}
        event={{ type: 'link', from: 'n0', to: 'n1' }}
        width={600}
        height={300}
      />,
    );
    const nodes = screen.getAllByTestId('node');
    expect(nodes).toHaveLength(4);
    const byId: Record<string, string | undefined> = {};
    for (const n of nodes) byId[n.dataset.nodeId ?? ''] = n.dataset.state;
    expect(byId).toEqual({ n0: 'visited', n1: 'default', n2: 'found', x: 'default' });
    expect(screen.getByText(/head/)).toBeInTheDocument();
    expect(screen.getByText(/cur/)).toBeInTheDocument();
    expect(screen.getByText('detached')).toBeInTheDocument();
    expect(container.querySelectorAll('line')).toHaveLength(2);
    expect(screen.getByText('∅')).toBeInTheDocument();
  });

  it('lays stacks out vertically', () => {
    const s = createLinkedSnapshot([1, 2], { mode: 'stack' });
    render(<LinkedRenderer snapshot={s} event={null} width={300} height={300} />);
    const [a, b] = screen.getAllByTestId('node');
    expect(a?.style.left).toBe(b?.style.left);
    expect(parseFloat(a?.style.top ?? '0')).toBeLessThan(parseFloat(b?.style.top ?? '0'));
    expect(screen.getByText(/top/)).toBeInTheDocument();
  });

  it('omits the null terminator when the last laid-out node still points somewhere', () => {
    let s = createLinkedSnapshot([1, 2]);
    s = applyLinkedEvent(s, { type: 'layout', ids: ['n0', 'n1'] });
    s = applyLinkedEvent(s, { type: 'link', from: 'n1', to: 'n0' });
    render(<LinkedRenderer snapshot={s} event={null} width={300} height={200} />);
    expect(screen.queryByText('∅')).toBeNull();
  });

  it('handles an empty structure', () => {
    render(
      <LinkedRenderer
        snapshot={createLinkedSnapshot([], { mode: 'queue' })}
        event={null}
        width={100}
        height={100}
      />,
    );
    expect(screen.getByText('Empty queue')).toBeInTheDocument();
  });
});
