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
  it('grows a stacked column past a short box rather than crushing a panel to a stripe', () => {
    // On a narrow screen the visualiser card is at its minimum height, and a column composite used
    // to divide that between its panels: a graph of a trie came out as a stripe of overlapping
    // circles. The Canvas scrolls, so the composite is free to ask for the height it needs.
    const s = createCompositeSnapshot(
      [
        { name: 'arr', kind: 'array', title: 'Text', state: createArraySnapshot([1, 2, 3]) },
        { name: 'tree', kind: 'tree', title: 'Trie', state: buildBst([2, 1, 3]) },
      ],
      { weights: [1, 3], direction: 'column' },
    );
    const short = render(<CompositeRenderer snapshot={s} event={null} width={360} height={120} />);
    const [text, trie] = short.getAllByTestId('panel');
    // Every panel clears its own floor, and the taller weight still gets the larger share.
    expect(parseFloat(text?.style.height ?? '0')).toBeGreaterThanOrEqual(64);
    expect(parseFloat(trie?.style.height ?? '0')).toBeGreaterThanOrEqual(160);
    expect(parseFloat(trie?.style.height ?? '0')).toBeGreaterThan(
      parseFloat(text?.style.height ?? '0'),
    );
    const box = short.getByTestId('composite-renderer');
    expect(parseFloat(box.style.height)).toBeGreaterThan(120);
    short.unmount();

    // Given room, the weights alone decide and nothing is padded out.
    const tall = render(<CompositeRenderer snapshot={s} event={null} width={360} height={900} />);
    expect(parseFloat(tall.getByTestId('composite-renderer').style.height)).toBe(900);
    const [wide, wider] = tall.getAllByTestId('panel');
    expect(parseFloat(wider?.style.height ?? '0')).toBeCloseTo(
      parseFloat(wide?.style.height ?? '0') * 3,
      0,
    );
  });
});
