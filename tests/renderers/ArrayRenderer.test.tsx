import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { applyArrayEvent, createArraySnapshot } from '@/engine/reducers/array';
import { ArrayRenderer } from '@/renderers/ArrayRenderer';

describe('ArrayRenderer', () => {
  it('renders bars, pointers, ranges, sorted and transient states', () => {
    let snapshot = createArraySnapshot([5, 1, 4]);
    snapshot = applyArrayEvent(snapshot, { type: 'pointer', name: 'j', index: 1 });
    snapshot = applyArrayEvent(snapshot, { type: 'range', name: 'unsorted', from: 0, to: 2 });
    snapshot = applyArrayEvent(snapshot, { type: 'markSorted', indices: [2] });
    snapshot = applyArrayEvent(snapshot, { type: 'aux', values: [9, 9] });
    render(
      <ArrayRenderer
        snapshot={snapshot}
        event={{ type: 'compare', indices: [0, 1] }}
        width={300}
        height={200}
      />,
    );
    const bars = screen.getAllByTestId('bar');
    expect(bars).toHaveLength(3);
    expect(bars.map((b) => b.dataset.state)).toEqual(['compare', 'compare', 'sorted']);
    expect(screen.getByText('j')).toBeInTheDocument();
    expect(screen.getByText('unsorted')).toBeInTheDocument();
    expect(screen.getByText('aux')).toBeInTheDocument();
  });

  it('highlights the target of a set event', () => {
    render(
      <ArrayRenderer
        snapshot={createArraySnapshot([1, 2])}
        event={{ type: 'set', index: 1, value: 9 }}
        width={100}
        height={100}
      />,
    );
    expect(screen.getAllByTestId('bar').map((b) => b.dataset.state)).toEqual(['default', 'active']);
  });

  it('handles an empty array', () => {
    render(
      <ArrayRenderer snapshot={createArraySnapshot([])} event={null} width={100} height={100} />,
    );
    expect(screen.getByText('Empty array')).toBeInTheDocument();
  });
});
