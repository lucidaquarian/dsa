import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { registry } from '@/algorithms';
import { generateGraph, PRESETS } from '@/algorithms/graphs/generate';
import {
  addEdge,
  addNode,
  emptyGraph,
  keepOrder,
  keepPositions,
  moveNode,
  parseText,
  removeEdge,
  removeNode,
  setDirected,
  setWeight,
  setWeighted,
  toText,
  VIEW_LABELS,
  type View,
} from '@/engine/graphSpec';
import { randomSeed } from '@/engine/random';
import type { GraphSpec } from '@/engine/reducers/graph';
import { decodeInput, encodeInput } from '@/engine/share';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useElementSize } from '@/hooks/useElementSize';
import { stateColor } from '@/theme/tokens';

const R = 17;
const PAD = 30;
/** Used until the container reports its size, and where there is no ResizeObserver at all. */
const FALLBACK = { width: 640, height: 420 };
const VIEWS: View[] = ['list', 'matrix', 'edges'];
/** One arrow-key press moves a node this far across the canvas. */
const NUDGE = 0.02;

/** Graph algorithms the editor can hand its graph to. */
const RUNNABLE = registry.all.filter((a) => a.structure === 'graph' && a.category === 'graph');

function starter(): GraphSpec {
  return generateGraph('connected', 7, 6, {});
}

/** A ring, so a node added without a position still lands somewhere sensible. */
function ringPosition(index: number, total: number): { x: number; y: number } {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
  return { x: 0.5 + 0.36 * Math.cos(angle), y: 0.5 + 0.36 * Math.sin(angle) };
}

/** Gives every node without a position a place on a ring, evenly spaced. */
function withPositions(spec: GraphSpec): GraphSpec {
  const missing = spec.nodes.filter((n) => !n.pos);
  if (missing.length === 0) return spec;
  const slots = new Map(missing.map((n, i) => [n.id, ringPosition(i, missing.length)]));
  return {
    ...spec,
    nodes: spec.nodes.map((n) => (n.pos ? n : { ...n, pos: slots.get(n.id) })),
  };
}

interface Selection {
  kind: 'node' | 'edge';
  id: string;
  index: number;
}

export function GraphEditorPage() {
  useDocumentTitle('Graph editor · AlgoGarden');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { ref, width: measuredWidth, height: measuredHeight } = useElementSize<HTMLDivElement>();
  const width = measuredWidth > 0 ? measuredWidth : FALLBACK.width;
  const height = measuredHeight > 0 ? measuredHeight : FALLBACK.height;
  const [spec, setSpec] = useState<GraphSpec>(() => {
    const encoded = params.get('g');
    const decoded = encoded === null ? undefined : decodeInput(encoded);
    const restored =
      decoded !== null && typeof decoded === 'object' && decoded !== undefined
        ? (decoded as GraphSpec)
        : undefined;
    return withPositions(restored?.nodes ? restored : starter());
  });
  const [selected, setSelected] = useState<Selection | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [view, setView] = useState<View>('list');
  const [draft, setDraft] = useState(() => toText('list', spec));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragging = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // The text follows the graph unless the reader is part way through editing it.
  const shown = toText(view, spec);
  const [seen, setSeen] = useState(shown);
  if (!dirty && shown !== seen) {
    setSeen(shown);
    setDraft(shown);
    setError(null);
  }

  const update = useCallback((next: GraphSpec) => {
    setSpec(withPositions(next));
    setDirty(false);
    setError(null);
  }, []);

  // Keep the graph in the address bar so an edited graph can be shared or reloaded.
  useEffect(() => {
    const encoded = encodeInput(spec);
    if (encoded === null || params.get('g') === encoded) return;
    setParams({ g: encoded }, { replace: true });
  }, [spec, params, setParams]);

  const nodeAt = (id: string) => spec.nodes.find((n) => n.id === id);
  const label = (id: string) => nodeAt(id)?.label ?? id;
  const point = (pos: { x: number; y: number }) => ({
    x: PAD + pos.x * Math.max(0, width - PAD * 2),
    y: PAD + pos.y * Math.max(0, height - PAD * 2),
  });
  /** Where a pointer is, as a fraction of the canvas, or null if the event carries no position. */
  const fraction = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return null;
    const at = {
      x: (clientX - box.left - PAD) / Math.max(1, box.width - PAD * 2),
      y: (clientY - box.top - PAD) / Math.max(1, box.height - PAD * 2),
    };
    return Number.isFinite(at.x) && Number.isFinite(at.y) ? at : null;
  };

  /** Selecting a second node connects the two; selecting the same one lets it go. */
  const touchNode = (id: string) => {
    if (connectFrom === null) {
      setConnectFrom(id);
      setSelected({ kind: 'node', id, index: spec.nodes.findIndex((n) => n.id === id) });
      return;
    }
    if (connectFrom === id) {
      setConnectFrom(null);
      return;
    }
    update(addEdge(spec, connectFrom, id));
    setConnectFrom(null);
    setSelected(null);
  };

  const deleteSelection = () => {
    if (!selected) return;
    update(
      selected.kind === 'node' ? removeNode(spec, selected.id) : removeEdge(spec, selected.index),
    );
    setSelected(null);
    setConnectFrom(null);
  };

  const apply = () => {
    const parsed = parseText(view, draft, spec.directed, spec.weighted);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    update(keepPositions(keepOrder(parsed.spec, spec), spec));
    setSelected(null);
    setConnectFrom(null);
  };

  const selectedEdge = selected?.kind === 'edge' ? spec.edges[selected.index] : undefined;
  const runnableLink = useMemo(() => encodeInput({ graph: spec }), [spec]);

  return (
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto p-3 lg:flex-row lg:overflow-hidden lg:p-4">
      <section className="card flex min-h-[460px] min-w-0 flex-1 flex-col overflow-hidden lg:min-h-0">
        <header className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[15px] font-semibold tracking-tight">Graph editor</h1>
            <span className="text-ink-muted text-[11px]">
              {spec.nodes.length} nodes, {spec.edges.length} edges
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={spec.directed ? 'btn btn-primary' : 'btn'}
              aria-pressed={spec.directed}
              onClick={() => {
                update(setDirected(spec, !spec.directed));
              }}
            >
              Directed
            </button>
            <button
              type="button"
              className={spec.weighted ? 'btn btn-primary' : 'btn'}
              aria-pressed={spec.weighted}
              onClick={() => {
                update(setWeighted(spec, !spec.weighted));
              }}
            >
              Weighted
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                update(addNode(spec));
              }}
            >
              Add node
            </button>
            <button type="button" className="btn" onClick={deleteSelection} disabled={!selected}>
              Delete
            </button>
          </div>
        </header>
        <p className="text-ink-muted border-border border-b px-4 py-1.5 text-[11px]">
          Click the canvas for a node, a node and then another to connect them, and anything
          selected to delete it. With the keyboard: tab to a node, Enter to select and connect,
          arrows to move it, Delete to remove it.
        </p>
        {/* The measured box must not grow with the SVG it sizes, or each frame measures wider. */}
        <div ref={ref} className="min-h-0 w-full min-w-0 flex-1 overflow-hidden p-2">
          {
            <svg
              ref={svgRef}
              width={width}
              height={height}
              data-testid="editor-canvas"
              className="touch-none select-none"
              onPointerDown={(e) => {
                if (e.target !== e.currentTarget) return;
                const at = fraction(e.clientX, e.clientY);
                update(
                  addNode(
                    spec,
                    at === null
                      ? undefined
                      : { x: Math.min(1, Math.max(0, at.x)), y: Math.min(1, Math.max(0, at.y)) },
                  ),
                );
                setSelected(null);
                setConnectFrom(null);
              }}
              onPointerMove={(e) => {
                const id = dragging.current;
                if (id === null) return;
                const at = fraction(e.clientX, e.clientY);
                if (at === null) return;
                setSpec((current) => moveNode(current, id, at));
              }}
              onPointerUp={() => {
                dragging.current = null;
              }}
            >
              {spec.edges.map((edge, i) => {
                const from = nodeAt(edge.from)?.pos;
                const to = nodeAt(edge.to)?.pos;
                if (!from || !to) return null;
                const a = point(from);
                const b = point(to);
                const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                const active = selected?.kind === 'edge' && selected.index === i;
                return (
                  <g key={`${edge.from}-${edge.to}-${i}`} data-testid="editor-edge">
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={active ? stateColor('active') : 'var(--color-border-strong)'}
                      strokeWidth={active ? 3 : 1.6}
                      markerEnd={spec.directed ? 'url(#editor-arrow)' : undefined}
                    />
                    <circle
                      cx={mid.x}
                      cy={mid.y}
                      r={10}
                      fill="var(--color-surface-raised)"
                      stroke={active ? stateColor('active') : 'var(--color-border)'}
                      tabIndex={0}
                      role="button"
                      aria-label={`Edge ${label(edge.from)} to ${label(edge.to)}${
                        spec.weighted ? `, weight ${edge.weight ?? 1}` : ''
                      }`}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelected({ kind: 'edge', id: `${edge.from}-${edge.to}`, index: i });
                        setConnectFrom(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelected({ kind: 'edge', id: `${edge.from}-${edge.to}`, index: i });
                        }
                        if (e.key === 'Delete' || e.key === 'Backspace') {
                          e.preventDefault();
                          update(removeEdge(spec, i));
                          setSelected(null);
                        }
                      }}
                    />
                    {spec.weighted && (
                      <text
                        x={mid.x}
                        y={mid.y + 4}
                        textAnchor="middle"
                        className="pointer-events-none text-[11px]"
                        fill="var(--color-ink)"
                      >
                        {edge.weight ?? 1}
                      </text>
                    )}
                  </g>
                );
              })}
              {spec.nodes.map((node) => {
                const at = point(node.pos ?? { x: 0.5, y: 0.5 });
                const active = selected?.kind === 'node' && selected.id === node.id;
                const pending = connectFrom === node.id;
                return (
                  <g
                    key={node.id}
                    data-testid="editor-node"
                    data-node-id={node.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Node ${node.label ?? node.id}`}
                    aria-pressed={pending}
                    className="cursor-pointer focus:outline-none"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      dragging.current = node.id;
                      (e.target as Element).setPointerCapture?.(e.pointerId);
                      touchNode(node.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        touchNode(node.id);
                      } else if (e.key === 'Delete' || e.key === 'Backspace') {
                        e.preventDefault();
                        update(removeNode(spec, node.id));
                        setSelected(null);
                        setConnectFrom(null);
                      } else if (e.key.startsWith('Arrow')) {
                        e.preventDefault();
                        const pos = node.pos ?? { x: 0.5, y: 0.5 };
                        const dx =
                          e.key === 'ArrowRight' ? NUDGE : e.key === 'ArrowLeft' ? -NUDGE : 0;
                        const dy = e.key === 'ArrowDown' ? NUDGE : e.key === 'ArrowUp' ? -NUDGE : 0;
                        update(moveNode(spec, node.id, { x: pos.x + dx, y: pos.y + dy }));
                      }
                    }}
                  >
                    <circle
                      cx={at.x}
                      cy={at.y}
                      r={R}
                      fill={
                        pending
                          ? stateColor('active')
                          : active
                            ? stateColor('compare')
                            : 'var(--color-surface-alt)'
                      }
                      stroke={pending || active ? 'transparent' : 'var(--color-state-default)'}
                      strokeWidth={2}
                    />
                    <text
                      x={at.x}
                      y={at.y + 4}
                      textAnchor="middle"
                      className="pointer-events-none text-[12px] font-medium"
                      fill={
                        pending
                          ? 'var(--color-state-active-ink)'
                          : active
                            ? 'var(--color-state-compare-ink)'
                            : 'var(--color-ink)'
                      }
                    >
                      {node.label ?? node.id}
                    </text>
                  </g>
                );
              })}
              <defs>
                <marker
                  id="editor-arrow"
                  viewBox="0 0 10 10"
                  refX={R + 9}
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="var(--color-border-strong)" />
                </marker>
              </defs>
            </svg>
          }
        </div>
        <footer className="border-border bg-surface-alt/60 flex flex-wrap items-center gap-3 border-t px-3 py-2 text-xs">
          {selectedEdge && spec.weighted && selected ? (
            <label className="flex items-center gap-2">
              <span className="text-ink-muted">
                Weight of {label(selectedEdge.from)}–{label(selectedEdge.to)}
              </span>
              <input
                type="number"
                aria-label="Edge weight"
                value={selectedEdge.weight ?? 1}
                onChange={(e) => {
                  update(setWeight(spec, selected.index, Number(e.target.value)));
                }}
                className="field w-20 px-2 py-1"
              />
            </label>
          ) : (
            <span className="text-ink-muted" data-testid="editor-hint">
              {connectFrom === null
                ? 'Nothing selected.'
                : `Connecting from ${label(connectFrom)}. Pick the other end.`}
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-ink-muted">Start from</span>
              <select
                aria-label="Start from"
                value=""
                onChange={(e) => {
                  const choice = e.target.value;
                  if (choice === '') return;
                  const preset = PRESETS[choice];
                  update(
                    preset ??
                      generateGraph('connected', randomSeed(), 6, {
                        directed: spec.directed,
                        weighted: spec.weighted,
                      }),
                  );
                  setSelected(null);
                }}
                className="field px-2 py-1"
              >
                <option value="">Choose…</option>
                <option value="random">Random connected graph</option>
                {Object.keys(PRESETS).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => {
                update(emptyGraph(spec.directed, spec.weighted));
                setSelected(null);
                setConnectFrom(null);
              }}
            >
              Clear
            </button>
            <label className="flex items-center gap-2">
              <span className="text-ink-muted">Run it in</span>
              <select
                aria-label="Run it in"
                value=""
                onChange={(e) => {
                  const algorithm = registry.byId(e.target.value);
                  if (!algorithm || runnableLink === null) return;
                  void navigate(`/${algorithm.category}/${algorithm.id}?input=${runnableLink}`);
                }}
                className="field px-2 py-1"
                disabled={spec.nodes.length === 0}
              >
                <option value="">Choose…</option>
                {RUNNABLE.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </footer>
      </section>
      <aside
        aria-label="Representations"
        className="flex w-full shrink-0 flex-col gap-3 lg:w-[380px] lg:min-h-0"
      >
        <div className="card flex min-h-[280px] flex-1 flex-col overflow-hidden lg:min-h-0">
          <div
            className="border-border flex items-center gap-1 border-b px-2 py-1.5"
            role="tablist"
            aria-label="Representation"
          >
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => {
                  setView(v);
                  setDraft(toText(v, spec));
                  setSeen(toText(v, spec));
                  setDirty(false);
                  setError(null);
                }}
                className={
                  'rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-[0.06em] uppercase transition-colors ' +
                  (view === v ? 'bg-accent-soft text-accent-ink' : 'text-ink-muted hover:text-ink')
                }
              >
                {VIEW_LABELS[v]}
              </button>
            ))}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
            <textarea
              aria-label={VIEW_LABELS[view]}
              value={draft}
              spellCheck={false}
              onChange={(e) => {
                setDraft(e.target.value);
                setDirty(true);
              }}
              onBlur={apply}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDraft(toText(view, spec));
                  setDirty(false);
                  setError(null);
                }
              }}
              className="field scroll-thin min-h-[160px] flex-1 p-2 font-mono text-[12px] leading-5"
            />
            {error !== null && (
              <p role="alert" className="text-[12px]" style={{ color: 'var(--color-state-error)' }}>
                {error}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-primary" onClick={apply} disabled={!dirty}>
                Apply
              </button>
              <span className="text-ink-muted text-[11px]">
                {dirty ? 'Edited. Apply, or press Escape to undo.' : 'In step with the drawing.'}
              </span>
            </div>
          </div>
        </div>
        <div className="card shrink-0 p-3 text-[12px] leading-relaxed">
          <p className="panel-title mb-1.5">The three views</p>
          <p className="text-ink-muted">
            The drawing, the adjacency list, the matrix and the edge list are the same graph.
            Editing any one of them changes the other three, so you can see what a row of the matrix
            means as an arrow, or what an arrow costs in a list.
          </p>
        </div>
      </aside>
    </div>
  );
}
