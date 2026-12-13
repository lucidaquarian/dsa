import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { generateGraph, PRESETS } from '@/algorithms/graphs/generate';
import {
  addEdge,
  addNode,
  emptyGraph,
  findEdge,
  keepOrder,
  keepPositions,
  moveNode,
  parseText,
  removeEdge,
  removeNode,
  sanitise,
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
const VIEWS: View[] = ['list', 'matrix', 'edges'];
/** One arrow-key press moves a node this far across the canvas. */
const NUDGE = 0.02;
/** Pointer movement under this many pixels still counts as a click, not a drag. */
const DRAG_SLOP = 4;
/** Used until the container reports its size, and where there is no ResizeObserver at all. */
const FALLBACK = { width: 640, height: 420 };

/** Graph algorithms the editor can hand its graph to. */
const RUNNABLE = registry.all.filter((a) => a.structure === 'graph' && a.category === 'graph');

/** A ring, so a node added without a position still lands somewhere sensible. */
function ringPosition(index: number, total: number): { x: number; y: number } {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
  return { x: 0.5 + 0.36 * Math.cos(angle), y: 0.5 + 0.36 * Math.sin(angle) };
}

/** Gives every node without a position a place on the ring, after the ones already placed. */
function withPositions(spec: GraphSpec): GraphSpec {
  const missing = spec.nodes.filter((n) => !n.pos);
  if (missing.length === 0) return spec;
  const placed = spec.nodes.length - missing.length;
  const slots = new Map(
    missing.map((n, i) => [n.id, ringPosition(placed + i, spec.nodes.length)] as const),
  );
  return { ...spec, nodes: spec.nodes.map((n) => (n.pos ? n : { ...n, pos: slots.get(n.id) })) };
}

function startingGraph(encoded: string | null): GraphSpec {
  const restored = encoded === null ? null : sanitise(decodeInput(encoded));
  return withPositions(restored ?? generateGraph('connected', 7, 6, {}));
}

/** What is selected, by identity: an index would point at the wrong edge after any edit. */
type Selection = { kind: 'node'; id: string } | { kind: 'edge'; from: string; to: string };

export function GraphEditorPage() {
  useDocumentTitle('Graph editor · AlgoGarden');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { ref, width: measuredWidth, height: measuredHeight } = useElementSize<HTMLDivElement>();
  const width = measuredWidth > 0 ? measuredWidth : FALLBACK.width;
  const height = measuredHeight > 0 ? measuredHeight : FALLBACK.height;
  const [spec, setSpec] = useState<GraphSpec>(() => startingGraph(params.get('g')));
  const [selected, setSelected] = useState<Selection | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [view, setView] = useState<View>('list');
  const [draft, setDraft] = useState(() => toText('list', spec));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [start, setStart] = useState('');
  const [runIn, setRunIn] = useState('');
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  // A state flag as well as the ref: the address bar is written once a drag ends, not per frame.
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tabRefs = useRef<Partial<Record<View, HTMLButtonElement | null>>>({});

  // The text follows the graph, except while the reader is part way through editing it.
  const shown = toText(view, spec);
  const [seen, setSeen] = useState(shown);
  if (!dirty && shown !== seen) {
    setSeen(shown);
    setDraft(shown);
  }

  /** Replaces the graph. Anything selected or half-connected refers to the old one, so it goes. */
  const replace = useCallback((next: GraphSpec) => {
    setSpec(withPositions(next));
    setSelected(null);
    setConnectFrom(null);
    setError(null);
  }, []);

  /** An edit that keeps the graph the reader is working on: the selection survives it. */
  const edit = useCallback((next: GraphSpec) => {
    setSpec(withPositions(next));
    setError(null);
  }, []);

  /** The graph as it would travel in a link, or null when it is too large for one. */
  const encoded = useMemo(() => encodeInput(spec), [spec]);
  const tooBig = encoded === null;

  // Keep the graph in the address bar, but not on every frame of a drag.
  useEffect(() => {
    if (dragging) return;
    const current = params.get('g');
    if (encoded === null) {
      // Too large for a link: better an empty bar than one that quietly reloads an older graph.
      if (current !== null) setParams({}, { replace: true });
      return;
    }
    if (current !== encoded) setParams({ g: encoded }, { replace: true });
  }, [encoded, dragging, params, setParams]);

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

  const focusCanvas = () => {
    svgRef.current?.focus();
  };

  const edgeIndex = (from: string, to: string): number =>
    spec.edges.findIndex(
      (e) => (e.from === from && e.to === to) || (!spec.directed && e.from === to && e.to === from),
    );

  /** Selecting a second node connects the two; selecting the same one lets it go. */
  const touchNode = (id: string) => {
    if (connectFrom === null || !nodeAt(connectFrom)) {
      setConnectFrom(id);
      setSelected({ kind: 'node', id });
      return;
    }
    if (connectFrom === id) {
      setConnectFrom(null);
      setSelected({ kind: 'node', id });
      return;
    }
    edit(addEdge(spec, connectFrom, id));
    setSelected({ kind: 'edge', from: connectFrom, to: id });
    setConnectFrom(null);
  };

  const deleteSelection = () => {
    if (!selected) return;
    if (selected.kind === 'node') {
      edit(removeNode(spec, selected.id));
    } else {
      const index = edgeIndex(selected.from, selected.to);
      if (index !== -1) edit(removeEdge(spec, index));
    }
    setSelected(null);
    setConnectFrom(null);
    focusCanvas();
  };

  const apply = () => {
    const parsed = parseText(view, draft, spec.directed, spec.weighted);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    // Only the edge list has no order of its own; a reordered list or matrix means it.
    const ordered = view === 'edges' ? keepOrder(parsed.spec, spec) : parsed.spec;
    const next = withPositions(keepPositions(ordered, spec));
    replace(next);
    setSeen(toText(view, next));
    setDraft(toText(view, next));
    setDirty(false);
  };

  const revert = () => {
    setDraft(shown);
    setSeen(shown);
    setDirty(false);
    setError(null);
  };

  const selectedEdge =
    selected?.kind === 'edge' ? findEdge(spec, selected.from, selected.to) : undefined;
  const description = selected
    ? selected.kind === 'node'
      ? `${label(selected.id)} selected.`
      : `Edge ${label(selected.from)}–${label(selected.to)} selected.`
    : 'Nothing selected.';
  const hint =
    connectFrom !== null
      ? `Connecting from ${label(connectFrom)}. Pick the other end.`
      : description;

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
            {/* `btn-on` rather than `btn-primary` on both toggles: Apply is the page's one real
                action, and three filled accent buttons left nothing to say which was which. */}
            <button
              type="button"
              className={spec.directed ? 'btn btn-on' : 'btn'}
              aria-pressed={spec.directed}
              onClick={() => {
                replace(setDirected(spec, !spec.directed));
              }}
            >
              Directed
            </button>
            <button
              type="button"
              className={spec.weighted ? 'btn btn-on' : 'btn'}
              aria-pressed={spec.weighted}
              onClick={() => {
                replace(setWeighted(spec, !spec.weighted));
              }}
            >
              Weighted
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                edit(addNode(spec));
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
          Click the canvas for a node, a node and then another to connect them, and Delete to remove
          what is selected. With the keyboard: tab to a node, Enter to select and connect, arrows to
          move it, Delete to remove it.
        </p>
        {/* The measured box must not grow with the SVG it sizes, or each frame measures wider. */}
        <div ref={ref} className="min-h-0 w-full min-w-0 flex-1 overflow-hidden">
          <svg
            ref={svgRef}
            width={width}
            height={height}
            tabIndex={-1}
            data-testid="editor-canvas"
            className="touch-none select-none"
            onPointerDown={(e) => {
              if (e.target !== e.currentTarget) return;
              const at = fraction(e.clientX, e.clientY);
              edit(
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
              const held = drag.current;
              if (held === null) return;
              if (
                !held.moved &&
                Math.abs(e.clientX - held.x) < DRAG_SLOP &&
                Math.abs(e.clientY - held.y) < DRAG_SLOP
              ) {
                return;
              }
              held.moved = true;
              const at = fraction(e.clientX, e.clientY);
              if (at === null) return;
              setSpec((current) => moveNode(current, held.id, at));
            }}
            onPointerUp={() => {
              drag.current = null;
              setDragging(false);
            }}
            onPointerLeave={() => {
              drag.current = null;
              setDragging(false);
            }}
          >
            {spec.edges.map((edge, i) => {
              const from = nodeAt(edge.from)?.pos;
              const to = nodeAt(edge.to)?.pos;
              if (!from || !to) return null;
              const a = point(from);
              const b = point(to);
              const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
              const active =
                selected?.kind === 'edge' && edgeIndex(selected.from, selected.to) === i;
              const select = () => {
                setSelected({ kind: 'edge', from: edge.from, to: edge.to });
                setConnectFrom(null);
              };
              // The midpoint disc is a control, not a node, and drawn as a permanent circle it
              // read as one: six nodes and nine edges put fifteen circles on the canvas, nine of
              // them blank. It shows itself when it has a weight to carry or when the edge is
              // selected, and otherwise waits for a hover or a focus (see `.edge-handle`).
              const handle = spec.weighted || active;
              return (
                <g key={`${edge.from}-${edge.to}`} data-testid="editor-edge">
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={active ? stateColor('active') : stateColor('default')}
                    strokeWidth={active ? 3 : 1.8}
                    markerEnd={spec.directed ? 'url(#editor-arrow)' : undefined}
                  />
                  {/* The whole edge answers a click, not just the middle of it — otherwise the
                      only way to reach an edge is a ten-pixel disc you cannot see. */}
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="transparent"
                    strokeWidth={14}
                    className="edge-hit cursor-pointer"
                    data-testid="editor-edge-hit"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      select();
                    }}
                  />
                  <circle
                    cx={mid.x}
                    cy={mid.y}
                    r={10}
                    fill={handle ? 'var(--color-surface-raised)' : 'transparent'}
                    stroke={
                      handle
                        ? active
                          ? stateColor('active')
                          : stateColor('default')
                        : 'transparent'
                    }
                    strokeWidth={active ? 2.5 : 1.5}
                    tabIndex={0}
                    role="button"
                    aria-label={`Edge ${label(edge.from)} to ${label(edge.to)}${
                      spec.weighted ? `, weight ${edge.weight ?? 1}` : ''
                    }${active ? ', selected' : ''}`}
                    className="edge-handle cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      select();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        select();
                      }
                      if (e.key === 'Delete' || e.key === 'Backspace') {
                        e.preventDefault();
                        edit(removeEdge(spec, i));
                        setSelected(null);
                        focusCanvas();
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
                  aria-label={`Node ${node.label ?? node.id}${
                    pending ? ', connecting from here' : active ? ', selected' : ''
                  }`}
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    drag.current = { id: node.id, x: e.clientX, y: e.clientY, moved: false };
                    setDragging(true);
                    setSelected({ kind: 'node', id: node.id });
                  }}
                  onPointerUp={(e) => {
                    const held = drag.current;
                    drag.current = null;
                    setDragging(false);
                    e.stopPropagation();
                    // A press that did not move is a click, and a click is what connects.
                    if (held === null || held.moved) return;
                    touchNode(node.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      touchNode(node.id);
                    } else if (e.key === 'Delete' || e.key === 'Backspace') {
                      e.preventDefault();
                      edit(removeNode(spec, node.id));
                      setSelected(null);
                      setConnectFrom(null);
                      focusCanvas();
                    } else if (e.key.startsWith('Arrow')) {
                      e.preventDefault();
                      const pos = node.pos ?? { x: 0.5, y: 0.5 };
                      const dx =
                        e.key === 'ArrowRight' ? NUDGE : e.key === 'ArrowLeft' ? -NUDGE : 0;
                      const dy = e.key === 'ArrowDown' ? NUDGE : e.key === 'ArrowUp' ? -NUDGE : 0;
                      edit(moveNode(spec, node.id, { x: pos.x + dx, y: pos.y + dy }));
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
                    stroke={pending || active ? 'transparent' : stateColor('default')}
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
                <path d="M0,0 L10,5 L0,10 z" fill={stateColor('default')} />
              </marker>
            </defs>
          </svg>
        </div>
        <footer className="border-border bg-surface-alt/60 flex flex-wrap items-center gap-3 border-t px-3 py-2 text-xs">
          {selectedEdge && spec.weighted && selected?.kind === 'edge' ? (
            <label className="flex items-center gap-2">
              <span className="text-ink-muted">
                Weight of {label(selected.from)}–{label(selected.to)}
              </span>
              <input
                type="number"
                aria-label="Edge weight"
                value={selectedEdge.weight ?? 1}
                onChange={(e) => {
                  const index = edgeIndex(selected.from, selected.to);
                  if (index !== -1) edit(setWeight(spec, index, Number(e.target.value)));
                }}
                className="field w-20 px-2 py-1"
              />
            </label>
          ) : (
            <span className="text-ink-muted" data-testid="editor-hint">
              {hint}
            </span>
          )}
          <span role="status" aria-live="polite" className="sr-only">
            {hint}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-ink-muted">Start from</span>
              <select
                aria-label="Start from"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                }}
                className="field px-2 py-1"
              >
                <option value="">Choose…</option>
                <option value="random">Random connected graph</option>
                <option value="empty">Nothing</option>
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
              disabled={start === ''}
              onClick={() => {
                const preset = PRESETS[start];
                replace(
                  start === 'empty'
                    ? emptyGraph(spec.directed, spec.weighted)
                    : (preset ??
                        generateGraph('connected', randomSeed(), 6, {
                          directed: spec.directed,
                          weighted: spec.weighted,
                        })),
                );
                setStart('');
              }}
            >
              Load
            </button>
            <label className="flex items-center gap-2">
              <span className="text-ink-muted">Run it in</span>
              <select
                aria-label="Run it in"
                value={runIn}
                onChange={(e) => {
                  setRunIn(e.target.value);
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
            <button
              type="button"
              className="btn"
              disabled={runIn === '' || spec.nodes.length === 0}
              onClick={() => {
                const algorithm = registry.byId(runIn);
                const encoded = encodeInput({ graph: spec });
                if (!algorithm || encoded === null) return;
                void navigate(`/${algorithm.category}/${algorithm.id}?input=${encoded}`);
              }}
            >
              Run
            </button>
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
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              e.preventDefault();
              e.stopPropagation();
              const at = VIEWS.indexOf(view);
              const step = e.key === 'ArrowRight' ? 1 : -1;
              const next = VIEWS[(at + step + VIEWS.length) % VIEWS.length];
              if (!next) return;
              setView(next);
              setDraft(toText(next, spec));
              setSeen(toText(next, spec));
              setDirty(false);
              setError(null);
              tabRefs.current[next]?.focus();
            }}
          >
            {VIEWS.map((v) => (
              <button
                key={v}
                ref={(el) => {
                  tabRefs.current[v] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${v}`}
                aria-selected={view === v}
                aria-controls={view === v ? 'representation' : undefined}
                tabIndex={view === v ? 0 : -1}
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
          <div
            id="representation"
            role="tabpanel"
            aria-labelledby={`tab-${view}`}
            className="flex min-h-0 flex-1 flex-col gap-2 p-3"
          >
            <textarea
              aria-label={VIEW_LABELS[view]}
              value={draft}
              spellCheck={false}
              onChange={(e) => {
                setDraft(e.target.value);
                setDirty(true);
              }}
              onBlur={() => {
                // Only a real edit is applied: leaving the box untouched must not re-read the graph.
                if (dirty) apply();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') revert();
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
            {tooBig && (
              <p className="text-[11px]" style={{ color: 'var(--color-state-error)' }}>
                This graph is too large to keep in the address bar, so a link no longer carries it.
                Make it smaller, or copy the text above.
              </p>
            )}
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
