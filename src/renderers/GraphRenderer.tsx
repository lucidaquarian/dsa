import {
  forceCenter,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import { motion } from 'motion/react';
import { useMemo } from 'react';
import type { GraphSnapshot } from '@/engine/trace';
import { stateColor, stateInk, type StateToken } from '@/theme/tokens';
import type { RendererProps } from './types';

const R = 16;
const PAD = 28;
/**
 * Sideways offset for each edge of an antiparallel pair. Wide enough that the two
 * weight labels, which are 16px tall, clear each other rather than overlapping.
 */
const SPLIT = 10;
/** How far a self-loop rises above its node, and how wide the loop is drawn. */
const LOOP_UP = 30;
const LOOP_WIDE = 24;

interface SimNode extends SimulationNodeDatum {
  id: string;
}

/**
 * Unit-square positions for every node. Fixed positions from the snapshot are
 * used as-is; the rest come from one deterministic force layout that is only
 * recomputed when the node or edge set changes.
 */
function layoutKey(snapshot: GraphSnapshot): string {
  const nodes = Object.keys(snapshot.nodes).join(',');
  const edges = Object.values(snapshot.edges)
    .map((e) => `${e.from}>${e.to}`)
    .join(',');
  const fixed = Object.values(snapshot.nodes)
    .map((n) => (n.pos ? `${n.id}@${n.pos.x},${n.pos.y}` : ''))
    .join(',');
  return `${nodes}|${edges}|${fixed}`;
}

function computeLayout(snapshot: GraphSnapshot): Map<string, { x: number; y: number }> {
  const ids = Object.keys(snapshot.nodes);
  const out = new Map<string, { x: number; y: number }>();
  if (ids.every((id) => snapshot.nodes[id]?.pos)) {
    for (const id of ids) {
      const p = snapshot.nodes[id]?.pos;
      if (p) out.set(id, { x: p.x, y: p.y });
    }
    return out;
  }
  const nodes: SimNode[] = ids.map((id, i) => {
    const p = snapshot.nodes[id]?.pos;
    return p
      ? { id, x: p.x * 100, y: p.y * 100, fx: p.x * 100, fy: p.y * 100 }
      : { id, x: 50 + 30 * Math.cos(i), y: 50 + 30 * Math.sin(i) };
  });
  const links: SimulationLinkDatum<SimNode>[] = Object.values(snapshot.edges).map((e) => ({
    source: e.from,
    target: e.to,
  }));
  const sim = forceSimulation(nodes)
    .force(
      'link',
      forceLink<SimNode, SimulationLinkDatum<SimNode>>(links)
        .id((d) => d.id)
        .distance(30),
    )
    .force('charge', forceManyBody().strength(-160))
    .force('center', forceCenter(50, 50))
    .stop();
  for (let i = 0; i < 300; i++) sim.tick();
  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  for (const n of nodes) {
    out.set(n.id, {
      x: nodes.length === 1 ? 0.5 : ((n.x ?? 0) - minX) / spanX,
      y: nodes.length === 1 ? 0.5 : ((n.y ?? 0) - minY) / spanY,
    });
  }
  return out;
}

/** Nodes and edges laid out by fixed positions or a frozen force layout, with arrowheads and weight labels. */
export function GraphRenderer({ snapshot, event, width, height }: RendererProps<'graph'>) {
  const key = layoutKey(snapshot);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the key captures everything the layout depends on
  const unit = useMemo(() => computeLayout(snapshot), [key]);
  const ids = Object.keys(snapshot.nodes);
  if (ids.length === 0 || width <= 0 || height <= 0) {
    return (
      <div className="text-ink-muted text-[15px]" data-testid="graph-renderer">
        Empty graph
      </div>
    );
  }
  const innerW = Math.max(1, width - PAD * 2);
  const innerH = Math.max(1, height - PAD * 2);
  const reverse = new Set(Object.values(snapshot.edges).map((e) => `${e.from}>${e.to}`));
  // Parallel edges — a multigraph draws several between the same pair — are spread into lanes
  // either side of the straight line. Without this they are painted exactly on top of each other
  // and a graph with three edges between two nodes is indistinguishable from one with a single
  // edge. Undirected pairs are keyed unordered so a-b and b-a share a lane group.
  const lanes = new Map<string, string[]>();
  const laneKey = (from: string, to: string) =>
    snapshot.directed ? `${from}>${to}` : [from, to].sort().join('-');
  for (const e of Object.values(snapshot.edges)) {
    if (e.from === e.to) continue;
    const key = laneKey(e.from, e.to);
    lanes.set(key, [...(lanes.get(key) ?? []), e.id]);
  }
  const pos = (id: string) => {
    const u = unit.get(id) ?? { x: 0.5, y: 0.5 };
    return { x: PAD + u.x * innerW, y: PAD + u.y * innerH };
  };

  const nodeTokens = new Map<string, StateToken>();
  for (const id of snapshot.visited) nodeTokens.set(id, 'visited');
  for (const h of snapshot.highlights) for (const id of h.ids) nodeTokens.set(id, h.style);
  const edgeTokens = new Map<string, StateToken>();
  for (const h of snapshot.edgeHighlights) for (const id of h.ids) edgeTokens.set(id, h.style);
  if (event) {
    if (event.type === 'visit' || event.type === 'addNode' || event.type === 'setNodeMeta')
      nodeTokens.set(event.id, 'active');
    if (event.type === 'addEdge' || event.type === 'setEdgeWeight')
      edgeTokens.set(event.id, 'active');
  }
  const pointersByNode = new Map<string, string[]>();
  for (const [name, id] of Object.entries(snapshot.pointers)) {
    const list = pointersByNode.get(id) ?? [];
    list.push(name);
    pointersByNode.set(id, list);
  }
  const tokens = [
    'default',
    'active',
    'compare',
    'swap',
    'sorted',
    'visited',
    'path',
    'found',
    'error',
    'muted',
  ] as StateToken[];

  return (
    <div className="relative select-none" style={{ width, height }} data-testid="graph-renderer">
      <svg width={width} height={height} className="absolute inset-0">
        <defs>
          {tokens.map((t) => (
            <marker
              key={t}
              id={`garrow-${t}`}
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={stateColor(t)} />
            </marker>
          ))}
        </defs>
        {Object.values(snapshot.edges).map((e) => {
          const a = pos(e.from);
          const b = pos(e.to);
          const token = edgeTokens.get(e.id) ?? 'default';
          if (e.from === e.to) {
            // A loop has no direction to point along, so it is drawn as a fixed arc over the node.
            const d =
              `M ${a.x - 6} ${a.y - R} C ${a.x - LOOP_WIDE} ${a.y - R - LOOP_UP}, ` +
              `${a.x + LOOP_WIDE} ${a.y - R - LOOP_UP}, ${a.x + 6} ${a.y - R}`;
            return (
              <g key={e.id} data-testid="edge" data-edge-id={e.id} data-state={token} data-loop="">
                <path
                  d={d}
                  fill="none"
                  stroke={stateColor(token)}
                  strokeWidth={token === 'default' ? 1.5 : 3}
                  strokeDasharray={token === 'visited' ? '7 4' : undefined}
                  data-testid={token === 'visited' ? 'visited-dash' : undefined}
                  markerEnd={snapshot.directed ? `url(#garrow-${token})` : undefined}
                />
                {snapshot.weighted && e.weight !== null && (
                  <g transform={`translate(${a.x}, ${a.y - R - LOOP_UP + 2})`}>
                    <rect
                      x={-11}
                      y={-8}
                      width={22}
                      height={16}
                      rx={4}
                      fill="var(--color-surface)"
                      stroke={stateColor(token)}
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={10}
                      fontFamily="ui-monospace, monospace"
                      fill="var(--color-ink)"
                      data-testid="weight"
                    >
                      {e.weight}
                    </text>
                  </g>
                )}
              </g>
            );
          }
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          // Antiparallel pairs in a directed graph are shifted sideways so both stay readable.
          const group = lanes.get(laneKey(e.from, e.to)) ?? [e.id];
          const lane = group.indexOf(e.id) - (group.length - 1) / 2;
          const apart = snapshot.directed && reverse.has(`${e.to}>${e.from}`) ? SPLIT : 0;
          const shift = apart + lane * SPLIT;
          const sx = -uy * shift;
          const sy = ux * shift;
          const x1 = a.x + ux * R + sx;
          const y1 = a.y + uy * R + sy;
          const x2 = b.x - ux * (snapshot.directed ? R + 2 : R) + sx;
          const y2 = b.y - uy * (snapshot.directed ? R + 2 : R) + sy;
          const mx = (a.x + b.x) / 2 + sx;
          const my = (a.y + b.y) / 2 + sy;
          return (
            <g key={e.id} data-testid="edge" data-edge-id={e.id} data-state={token}>
              {/* A visited edge is dashed as well as purple. The ring a visited node wears is a
                  shape for a node and means nothing on a line, and `compare` against `visited` is
                  one colour to a deuteranope — on the multiway trees, where the spine of the walk
                  is drawn in it, that is the edge the page is about. */}
              <motion.line
                initial={false}
                animate={{ x1, y1, x2, y2 }}
                transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                stroke={stateColor(token)}
                strokeWidth={token === 'default' ? 1.5 : 3}
                strokeDasharray={token === 'visited' ? '7 4' : undefined}
                data-testid={token === 'visited' ? 'visited-dash' : undefined}
                markerEnd={snapshot.directed ? `url(#garrow-${token})` : undefined}
              />
              {snapshot.weighted && e.weight !== null && (
                <g transform={`translate(${mx}, ${my})`}>
                  <rect
                    x={-11}
                    y={-8}
                    width={22}
                    height={16}
                    rx={4}
                    fill="var(--color-surface)"
                    stroke={stateColor(token)}
                    strokeWidth={1}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={10}
                    fontFamily="ui-monospace, monospace"
                    fill="var(--color-ink)"
                    data-testid="weight"
                  >
                    {e.weight}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {ids.map((id) => {
          const p = pos(id);
          const node = snapshot.nodes[id];
          const token = nodeTokens.get(id) ?? 'default';
          const colored = token !== 'default';
          const names = pointersByNode.get(id);
          const meta = node
            ? Object.entries(node.meta)
                .map(([k, v]) => `${k}=${v}`)
                .join(' ')
            : '';
          return (
            <motion.g
              key={id}
              data-testid="node"
              data-node-id={id}
              data-state={token}
              initial={false}
              animate={{ x: p.x, y: p.y }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            >
              {/*
                A visited node carries a halo as well as a colour.
                Blue against purple is ΔE 39 apart for normal vision and 2.7 for a deuteranope,
                who sees one hue — and on a traversal those are the node in hand and the nodes
                already done, which is the whole story the page is telling. The ring is a second
                concentric circle with the canvas showing between it and the fill, so what reads
                is the shape, not the colour it happens to be drawn in. Outside the node rather
                than inside it, where it would crowd the label at r=16.
              */}
              {token === 'visited' && (
                <circle
                  r={R + 3}
                  fill="none"
                  stroke={stateColor(token)}
                  strokeWidth={1.5}
                  data-testid="visited-halo"
                />
              )}
              <circle
                r={R}
                fill={colored ? stateColor(token) : 'var(--color-surface-alt)'}
                stroke={colored ? stateColor(token) : 'var(--color-state-default)'}
                strokeWidth={2}
                style={{ transition: 'fill 150ms, stroke 150ms' }}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fontFamily="ui-monospace, monospace"
                fill={colored ? stateInk(token) : 'var(--color-ink)'}
              >
                {node?.label ?? id}
              </text>
              {meta && (
                // Near the right edge the label would run off the canvas, so it flips to the left.
                <text
                  x={p.x + R + 3 + meta.length * 5.5 > width ? -(R + 3) : R + 3}
                  y={-R + 4}
                  textAnchor={p.x + R + 3 + meta.length * 5.5 > width ? 'end' : 'start'}
                  fontSize={10}
                  fill="var(--color-ink-muted)"
                  data-testid="meta"
                >
                  {meta}
                </text>
              )}
              {names && (
                <text
                  y={-R - 6}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill={stateColor('pointer')}
                  data-testid="pointer"
                >
                  {names.join(',')}
                </text>
              )}
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
