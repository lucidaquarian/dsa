import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { applyArrayEvent, createArraySnapshot } from '@/engine/reducers/array';
import { ArrayRenderer, labelFits } from '@/renderers/ArrayRenderer';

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

  /**
   * A race lane draws the same chart a third the width, and a two-slot bracket with
   * `sorted prefix` written over it wrapped the label four words deep straight across the bars.
   */
  describe('a region label never spills out of its bracket', () => {
    const withRange = (name: string, width: number) => {
      let snapshot = createArraySnapshot([5, 1, 4, 2, 8, 3]);
      snapshot = applyArrayEvent(snapshot, { type: 'range', name, from: 0, to: 1 });
      render(<ArrayRenderer snapshot={snapshot} event={null} width={width} height={200} />);
    };

    it('writes the name when the bracket is wide enough for it', () => {
      withRange('sorted prefix', 900);
      expect(screen.getByTestId('range-label')).toHaveTextContent('sorted prefix');
    });

    it('drops the name, not the bracket, when it is not', () => {
      withRange('sorted prefix', 200);
      expect(screen.queryByTestId('range-label')).toBeNull();
      // The bracket still says where the region is, and the name is still reachable on hover.
      expect(screen.getByTitle('sorted prefix')).toBeInTheDocument();
    });

    it('measures the name rather than the width alone', () => {
      expect(labelFits('sorted prefix', 60)).toBe(false);
      expect(labelFits('gap', 60)).toBe(true);
    });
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

describe('ArrayRenderer string mode', () => {
  it('draws character cells, the pattern window at its offset, window highlights, and pointers', () => {
    const codes = Array.from('abcab', (c) => c.codePointAt(0) ?? 0);
    let s = createArraySnapshot(codes, { mode: 'chars' });
    s = applyArrayEvent(s, { type: 'window', values: codes.slice(0, 2), offset: 3 });
    s = applyArrayEvent(s, { type: 'highlightWindow', indices: [0], style: 'compare' });
    s = applyArrayEvent(s, { type: 'highlight', indices: [3, 4], style: 'found' });
    s = applyArrayEvent(s, { type: 'pointer', name: 's', index: 3 });
    s = applyArrayEvent(s, { type: 'aux', values: [0, 0] });
    render(
      <ArrayRenderer
        snapshot={s}
        event={{ type: 'compare', indices: [1, 1] }}
        width={400}
        height={200}
      />,
    );
    expect(screen.getByTestId('array-renderer').dataset.mode).toBe('chars');
    const chars = screen.getAllByTestId('char');
    expect(chars.map((c) => c.textContent)).toEqual(['a', 'b', 'c', 'a', 'b']);
    expect(chars[1]?.dataset.state).toBe('compare');
    expect(chars[3]?.dataset.state).toBe('found');
    const win = screen.getAllByTestId('window-char');
    expect(win.map((c) => c.textContent)).toEqual(['a', 'b']);
    expect(win[0]?.dataset.state).toBe('compare');
    expect(win[1]?.dataset.state).toBe('default');
    expect(parseFloat(win[0]?.style.left ?? '0')).toBeCloseTo(
      parseFloat(chars[3]?.style.left ?? '0'),
    );
    expect(screen.getByTestId('pointer')).toHaveTextContent('s');
  });
});

describe('ArrayRenderer string mode layout', () => {
  it('keeps pointers below the index row without a window, shows glyphs for space and emoji, and fits the height', () => {
    const codes = Array.from('a 😀', (c) => c.codePointAt(0) ?? 0);
    let s = createArraySnapshot(codes, { mode: 'chars' });
    s = applyArrayEvent(s, { type: 'pointer', name: 'i', index: 0 });
    s = applyArrayEvent(s, { type: 'aux', values: [0, 1, 2] });
    render(<ArrayRenderer snapshot={s} event={null} width={320} height={90} />);
    const chars = screen.getAllByTestId('char');
    expect(chars.map((c) => c.textContent)).toEqual(['a', '␣', '😀']);
    const cellBottom =
      parseFloat(chars[0]?.style.top ?? '0') + parseFloat(chars[0]?.style.height ?? '0');
    const pointerTop = parseFloat(screen.getByTestId('pointer').style.top);
    expect(pointerTop).toBeGreaterThanOrEqual(cellBottom + 10);
    expect(parseFloat(chars[0]?.style.height ?? '0')).toBeLessThan(40);
  });

  it('never lets the text row exceed the width at 28 characters on a narrow canvas', () => {
    const codes = Array.from('abcdefghijklmnopqrstuvwxyzab', (c) => c.codePointAt(0) ?? 0);
    const s = createArraySnapshot(codes, { mode: 'chars' });
    render(<ArrayRenderer snapshot={s} event={null} width={320} height={200} />);
    const chars = screen.getAllByTestId('char');
    const last = chars[chars.length - 1];
    expect(
      parseFloat(last?.style.left ?? '0') + parseFloat(last?.style.width ?? '0'),
    ).toBeLessThanOrEqual(320);
  });
});
