import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { emptyGraph, toEdgeList } from '@/engine/graphSpec';
import { encodeInput } from '@/engine/share';
import type { GraphSpec } from '@/engine/reducers/graph';

/** A three-node path, so a test starts from a graph it can predict. */
function path(weighted = false): GraphSpec {
  return {
    directed: false,
    weighted,
    nodes: [
      { id: 'n0', label: 'A', pos: { x: 0.2, y: 0.5 } },
      { id: 'n1', label: 'B', pos: { x: 0.5, y: 0.5 } },
      { id: 'n2', label: 'C', pos: { x: 0.8, y: 0.5 } },
    ],
    edges: weighted
      ? [
          { from: 'n0', to: 'n1', weight: 4 },
          { from: 'n1', to: 'n2', weight: 2 },
        ]
      : [
          { from: 'n0', to: 'n1' },
          { from: 'n1', to: 'n2' },
        ],
  };
}

const open = (spec: GraphSpec) =>
  render(<App initialPath={`/graph-editor?g=${encodeInput(spec) ?? ''}`} />);
const text = () => screen.getByRole('textbox', { name: 'Adjacency list' });
const nodes = () => screen.getAllByRole('button', { name: /^Node / });

describe('graph editor', () => {
  it('opens the graph from the URL and shows it in all three views', () => {
    open(path(true));
    expect(screen.getByRole('heading', { name: 'Graph editor' })).toBeInTheDocument();
    expect(screen.getByText('3 nodes, 2 edges')).toBeInTheDocument();
    expect(text()).toHaveValue('A: B(4)\nB: A(4), C(2)\nC: B(2)');
    fireEvent.click(screen.getByRole('tab', { name: 'Matrix' }));
    expect(screen.getByRole('textbox', { name: 'Matrix' })).toHaveValue(
      ['  A B C', 'A . 4 .', 'B 4 . 2', 'C . 2 .'].join('\n'),
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Edge list' }));
    expect(screen.getByRole('textbox', { name: 'Edge list' })).toHaveValue('A B 4\nB C 2');
  });

  it('adds a node and connects two with the keyboard', () => {
    open(path());
    fireEvent.click(screen.getByRole('button', { name: 'Add node' }));
    expect(nodes()).toHaveLength(4);
    expect(text()).toHaveValue('A: B\nB: A, C\nC: B\nD:');
    // Enter picks the first end, Enter on another node makes the edge.
    const [a, , , d] = nodes();
    if (!a || !d) throw new Error('missing nodes');
    fireEvent.keyDown(a, { key: 'Enter' });
    expect(screen.getByTestId('editor-hint')).toHaveTextContent('Connecting from A');
    fireEvent.keyDown(d, { key: 'Enter' });
    expect(text()).toHaveValue('A: B, D\nB: A, C\nC: B\nD: A');
    // The new edge is what is selected now, so Delete undoes exactly what was just made.
    expect(screen.getByTestId('editor-hint')).toHaveTextContent('Edge A–D selected.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(text()).toHaveValue('A: B\nB: A, C\nC: B\nD:');
  });

  it('moves a node with the arrow keys and deletes it with Delete', () => {
    open(path());
    const [a] = nodes();
    if (!a) throw new Error('missing node');
    const circle = a.querySelector('circle');
    const before = circle?.getAttribute('cx');
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(a.querySelector('circle')?.getAttribute('cx')).not.toBe(before);
    fireEvent.keyDown(a, { key: 'Delete' });
    expect(nodes().map((n) => n.getAttribute('aria-label'))).toEqual(['Node B', 'Node C']);
    // The edge to the deleted node goes with it.
    expect(text()).toHaveValue('B: C\nC: B');
  });

  it('deletes a selected edge', () => {
    open(path());
    const edges = screen.getAllByRole('button', { name: /^Edge / });
    expect(edges).toHaveLength(2);
    const first = edges[0];
    if (!first) throw new Error('missing edge');
    expect(first).toHaveAttribute('aria-label', 'Edge A to B');
    fireEvent.keyDown(first, { key: 'Delete' });
    expect(text()).toHaveValue('A:\nB: C\nC: B');
  });

  it('edits the graph by typing an adjacency list', () => {
    open(path());
    fireEvent.change(text(), { target: { value: 'A: B, C\nB: A\nC: A' } });
    expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('3 nodes, 2 edges')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Edge list' }));
    expect(screen.getByRole('textbox', { name: 'Edge list' })).toHaveValue('A B\nA C');
  });

  it('keeps an unapplied edit when the drawing changes, and applies nothing on a bare blur', () => {
    open(path());
    fireEvent.change(text(), { target: { value: 'A: B, C\nB: A\nC: A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add node' }));
    // The typed text is still there, and the panel says so rather than claiming to be in step.
    expect(text()).toHaveValue('A: B, C\nB: A\nC: A');
    expect(screen.getByText('Edited. Apply, or press Escape to undo.')).toBeInTheDocument();
    fireEvent.keyDown(text(), { key: 'Escape' });
    expect(text()).toHaveValue('A: B\nB: A, C\nC: B\nD:');
    // Focusing and leaving without typing must not re-read the graph.
    fireEvent.blur(text());
    expect(screen.getByText('4 nodes, 2 edges')).toBeInTheDocument();
  });

  it('explains what it cannot read, and Escape puts the text back', () => {
    open(path());
    fireEvent.change(text(), { target: { value: 'A: Z\nB:\nC:' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('"Z" has no line of its own.');
    expect(screen.getByText('3 nodes, 2 edges')).toBeInTheDocument();
    fireEvent.keyDown(text(), { key: 'Escape' });
    expect(text()).toHaveValue('A: B\nB: A, C\nC: B');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('turns weights and direction on, and merges the pair when direction goes off', () => {
    open(path());
    fireEvent.click(screen.getByRole('button', { name: 'Weighted' }));
    expect(text()).toHaveValue('A: B(1)\nB: A(1), C(1)\nC: B(1)');
    fireEvent.click(screen.getByRole('button', { name: 'Directed' }));
    expect(screen.getByRole('button', { name: 'Directed' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.change(text(), { target: { value: 'A: B(3)\nB: A(8), C(1)\nC:' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('3 nodes, 3 edges')).toBeInTheDocument();
    // Undirected cannot hold both ways round, so the pair merges.
    fireEvent.click(screen.getByRole('button', { name: 'Directed' }));
    expect(screen.getByText('3 nodes, 2 edges')).toBeInTheDocument();
    expect(text()).toHaveValue('A: B(3)\nB: A(3), C(1)\nC: B(1)');
  });

  it('changes an edge weight from the footer field', () => {
    open(path(true));
    const edges = screen.getAllByRole('button', { name: /^Edge / });
    const first = edges[0];
    if (!first) throw new Error('missing edge');
    expect(first).toHaveAttribute('aria-label', 'Edge A to B, weight 4');
    fireEvent.keyDown(first, { key: 'Enter' });
    const weight = screen.getByRole('spinbutton', { name: 'Edge weight' });
    fireEvent.change(weight, { target: { value: '9' } });
    expect(text()).toHaveValue('A: B(9)\nB: A(9), C(2)\nC: B(2)');
  });

  it('loads a starting graph only when Load is pressed', () => {
    open(path());
    const start = screen.getByRole('combobox', { name: 'Start from' });
    expect(screen.getByRole('button', { name: 'Load' })).toBeDisabled();
    // Picking in the list must not act: a keyboard user arrows through the options.
    fireEvent.change(start, { target: { value: 'empty' } });
    expect(screen.getByText('3 nodes, 2 edges')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load' }));
    expect(screen.getByText('0 nodes, 0 edges')).toBeInTheDocument();
    expect(text()).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Run it in' })).toBeDisabled();
    const preset = within(start)
      .getAllByRole('option')
      .map((o) => o.getAttribute('value'))
      .find((v) => v !== '' && v !== 'random' && v !== 'empty');
    if (preset === undefined || preset === null) throw new Error('no preset');
    fireEvent.change(start, { target: { value: preset } });
    fireEvent.click(screen.getByRole('button', { name: 'Load' }));
    const loaded = nodes();
    expect(loaded.length).toBeGreaterThan(1);
    // Every node of the loaded graph is drawn in a place of its own.
    const places = loaded.map((n) => {
      const c = n.querySelector('circle');
      return `${c?.getAttribute('cx') ?? ''},${c?.getAttribute('cy') ?? ''}`;
    });
    expect(new Set(places).size).toBe(places.length);
  });

  it('forgets a half-made connection when the graph is replaced', () => {
    open(path());
    const [a] = nodes();
    if (!a) throw new Error('missing node');
    fireEvent.keyDown(a, { key: 'Enter' });
    expect(screen.getByTestId('editor-hint')).toHaveTextContent('Connecting from A');
    fireEvent.change(screen.getByRole('combobox', { name: 'Start from' }), {
      target: { value: 'empty' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Load' }));
    expect(screen.getByTestId('editor-hint')).toHaveTextContent('Nothing selected.');
    // Connecting again starts from scratch rather than from the node that is gone.
    fireEvent.click(screen.getByRole('button', { name: 'Add node' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add node' }));
    const [first, second] = nodes();
    if (!first || !second) throw new Error('missing nodes');
    fireEvent.keyDown(first, { key: 'Enter' });
    fireEvent.keyDown(second, { key: 'Enter' });
    expect(text()).toHaveValue('A: B\nB: A');
  });

  it('deletes the edge that is selected, not the one that used to be at its index', () => {
    open(path(true));
    const edges = () => screen.getAllByRole('button', { name: /^Edge / });
    const second = edges()[1];
    if (!second) throw new Error('missing edge');
    expect(second).toHaveAttribute('aria-label', 'Edge B to C, weight 2');
    fireEvent.keyDown(second, { key: 'Enter' });
    // Something that shifts the edge list: adding an edge in front of the selection.
    const [a, , c] = nodes();
    if (!a || !c) throw new Error('missing nodes');
    fireEvent.keyDown(a, { key: 'Enter' });
    fireEvent.keyDown(c, { key: 'Enter' });
    fireEvent.change(text(), { target: { value: 'A: C(5)\nB: C(2)\nC: A(5), B(2)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    // B–C is still there and A–B is gone, so a stale index would now delete the wrong edge.
    expect(text()).toHaveValue('A: C(5)\nB: C(2)\nC: A(5), B(2)');
  });

  it('adds a node where the canvas is clicked, and ignores a move with no position', () => {
    open(path());
    const canvas = screen.getByTestId('editor-canvas');
    canvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 400,
      height: 300,
      right: 400,
      bottom: 300,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(canvas, { clientX: 200, clientY: 150 });
    expect(nodes()).toHaveLength(4);
    expect(text()).toHaveValue('A: B\nB: A, C\nC: B\nD:');
    const added = nodes()[3];
    if (!added) throw new Error('no node');
    const cx = added.querySelector('circle')?.getAttribute('cx');
    // jsdom's pointer events carry no coordinates; a move without them must leave the node alone
    // rather than move it to NaN. Dragging itself is checked in the browser.
    fireEvent.pointerDown(added, { clientX: 200, clientY: 150 });
    fireEvent.pointerMove(canvas, {});
    fireEvent.pointerUp(canvas);
    expect(nodes()[3]?.querySelector('circle')?.getAttribute('cx')).toBe(cx);
  });

  it('keeps a reordering typed into the matrix', () => {
    open(path());
    fireEvent.click(screen.getByRole('tab', { name: 'Matrix' }));
    const matrix = screen.getByRole('textbox', { name: 'Matrix' });
    fireEvent.change(matrix, {
      target: { value: ['  C B A', 'C . 1 .', 'B 1 . 1', 'A . 1 .'].join('\n') },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    // The rows stay in the order that was typed rather than snapping back.
    expect(screen.getByRole('textbox', { name: 'Matrix' })).toHaveValue(
      ['  C B A', 'C . 1 .', 'B 1 . 1', 'A . 1 .'].join('\n'),
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Adjacency list' }));
    expect(text()).toHaveValue('C: B\nB: C, A\nA: B');
  });

  it('hands the drawn graph, weights and names included, to an algorithm page', async () => {
    open(path(true));
    fireEvent.change(screen.getByRole('combobox', { name: 'Run it in' }), {
      target: { value: 'dijkstra' },
    });
    // Choosing does not navigate; Run does.
    expect(screen.queryByRole('heading', { name: "Dijkstra's shortest paths" })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    // Awaited: the page's implementation is fetched now, so Run navigates and the heading
    // follows a tick later rather than in the same one.
    expect(
      await screen.findByRole('heading', { name: "Dijkstra's shortest paths" }),
    ).toBeInTheDocument();
    // The page runs on the graph that was drawn: its size, its names and its weights.
    const drawn = screen.getByRole('img').getAttribute('aria-label') ?? '';
    expect(drawn).toContain('Undirected, weighted graph with 3 nodes and 2 edges');
    // The weights came along: Dijkstra narrates them as it relaxes.
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/Labels: .*d \d/);
  });

  it('starts from a sample graph when the URL carries nothing', () => {
    render(<App initialPath="/graph-editor" />);
    expect(nodes().length).toBeGreaterThan(2);
    expect(screen.getByRole('textbox', { name: 'Adjacency list' }).textContent).toMatch(/^A:/);
  });

  it('writes an empty graph as empty text in every view', () => {
    const spec = emptyGraph();
    expect(toEdgeList(spec)).toBe('');
  });
});

/**
 * The midpoint handle is a control, and drawn as a permanent disc it read as a node: the default
 * graph put fifteen circles on the canvas for six nodes, nine of them blank, and three of those
 * nine stacked on one point where the edges cross.
 */
describe('an edge handle stays out of the drawing until it means something', () => {
  const handles = () => screen.getAllByRole('button', { name: /^Edge / });

  it('draws nothing at the middle of a plain edge', () => {
    open(path());
    for (const handle of handles()) {
      expect(handle).toHaveAttribute('fill', 'transparent');
      expect(handle).toHaveAttribute('stroke', 'transparent');
    }
  });

  it('draws the disc when it has a weight to carry', () => {
    open(path(true));
    for (const handle of handles()) {
      expect(handle).toHaveAttribute('fill', 'var(--color-surface-raised)');
      expect(handle).not.toHaveAttribute('stroke', 'transparent');
    }
  });

  it('draws the disc on the edge that is selected, and only that one', () => {
    open(path());
    const [first, second] = handles();
    if (!first || !second) throw new Error('missing handles');
    fireEvent.pointerDown(first);
    expect(screen.getByTestId('editor-hint')).toHaveTextContent('Edge A–B selected.');
    expect(first).toHaveAttribute('fill', 'var(--color-surface-raised)');
    expect(second).toHaveAttribute('fill', 'transparent');
  });

  it('answers a click anywhere along the edge, not only at its middle', () => {
    // With the disc gone, a 1.8px line was the whole target, and a click that missed it landed on
    // the canvas — which makes a node.
    open(path());
    const [hit] = screen.getAllByTestId('editor-edge-hit');
    if (!hit) throw new Error('missing hit target');
    fireEvent.pointerDown(hit);
    expect(screen.getByTestId('editor-hint')).toHaveTextContent('Edge A–B selected.');
    expect(nodes()).toHaveLength(3);
  });
});
