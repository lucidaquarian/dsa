import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { applyGridEvent, createGridSnapshot } from '@/engine/reducers/grid';
import { GridRenderer } from '@/renderers/GridRenderer';

describe('GridRenderer', () => {
  it('renders cells with labels, path, highlight, pointer, and dependency arrows', () => {
    let s = createGridSnapshot(2, 3, {
      fill: 0,
      rowLabels: ['r0', 'r1'],
      colLabels: ['a', 'b', 'c'],
    });
    s = applyGridEvent(s, { type: 'setCell', row: 1, col: 2, value: 9 });
    s = applyGridEvent(s, { type: 'pathCell', cells: [[0, 0]] });
    s = applyGridEvent(s, { type: 'highlightCell', cells: [[0, 1]], style: 'visited' });
    // A persistent highlight on a path cell must not hide the path.
    s = applyGridEvent(s, { type: 'highlightCell', cells: [[0, 0]], style: 'sorted' });
    s = applyGridEvent(s, { type: 'pointer', name: 'k', cell: [1, 0] });
    const { container } = render(
      <GridRenderer
        snapshot={s}
        event={{
          type: 'dependency',
          target: [1, 2],
          sources: [
            [0, 2],
            [1, 1],
          ],
        }}
        width={300}
        height={200}
      />,
    );
    const cells = screen.getAllByTestId('cell');
    expect(cells).toHaveLength(6);
    expect(cells.map((c) => c.dataset.state)).toEqual([
      'path',
      'visited',
      'compare',
      'default',
      'compare',
      'active',
    ]);
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(screen.getByText('r1')).toBeInTheDocument();
    expect(screen.getByText('c')).toBeInTheDocument();
    expect(screen.getByText('k')).toBeInTheDocument();
    expect(container.querySelectorAll('line')).toHaveLength(2);
  });

  it('handles an empty grid', () => {
    render(
      <GridRenderer snapshot={createGridSnapshot(0, 0)} event={null} width={100} height={100} />,
    );
    expect(screen.getByText('Empty grid')).toBeInTheDocument();
  });
});

describe('GridRenderer precedence', () => {
  it('lets a transient active cell win over the path', () => {
    let s = createGridSnapshot(1, 2, { fill: 0 });
    s = applyGridEvent(s, {
      type: 'pathCell',
      cells: [
        [0, 0],
        [0, 1],
      ],
    });
    render(
      <GridRenderer
        snapshot={s}
        event={{ type: 'setCell', row: 0, col: 1, value: 3 }}
        width={200}
        height={100}
      />,
    );
    const cells = screen.getAllByTestId('cell');
    expect(cells.map((c) => c.dataset.state)).toEqual(['path', 'active']);
  });
});
