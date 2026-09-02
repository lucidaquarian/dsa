import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createArraySnapshot } from '@/engine/reducers/array';
import { createCompositeSnapshot } from '@/engine/reducers/composite';
import { buildBst } from '@/engine/reducers/tree';
import { CompositeRenderer } from '@/renderers/CompositeRenderer';

describe('CompositeRenderer', () => {
  it('renders each panel with its title and routes the sub-event', () => {
    const s = createCompositeSnapshot(
      [
        { name: 'arr', kind: 'array', title: 'Heap array', state: createArraySnapshot([1, 2, 3]) },
        { name: 'tree', kind: 'tree', title: 'Heap tree', state: buildBst([2, 1, 3]) },
      ],
      { weights: [1, 2] },
    );
    render(
      <CompositeRenderer
        snapshot={s}
        event={{
          type: 'panels',
          events: [{ name: 'arr', kind: 'array', event: { type: 'swap', indices: [0, 1] } }],
        }}
        width={900}
        height={300}
      />,
    );
    expect(screen.getAllByTestId('panel')).toHaveLength(2);
    expect(screen.getByText('Heap array')).toBeInTheDocument();
    expect(screen.getByText('Heap tree')).toBeInTheDocument();
    expect(screen.getAllByTestId('bar').map((b) => b.dataset.state)).toEqual([
      'swap',
      'swap',
      'default',
    ]);
    expect(screen.getAllByTestId('node')).toHaveLength(3);
    const [a, b] = screen.getAllByTestId('panel');
    expect(parseFloat(a?.style.width ?? '0')).toBeLessThan(parseFloat(b?.style.width ?? '0'));
  });
});
