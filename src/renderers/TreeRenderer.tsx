import { hierarchy, tree as d3tree, type HierarchyPointNode } from 'd3-hierarchy';
import { motion } from 'motion/react';
import { reachable } from '@/engine/reducers/tree';
import type { TreeSnapshot } from '@/engine/trace';
import { stateColor, stateInk, type StateToken } from '@/theme/tokens';
import type { RendererProps } from './types';

interface Datum {
  id: string | null;
}

const R_MAX = 20;
const R_MIN = 10;
const LABEL_ROW = 22;

function buildHierarchy(snapshot: TreeSnapshot) {
  const seen = new Set<string>();
  const children = (d: Datum): Datum[] | undefined => {
    if (d.id === null) return undefined;
    const node = snapshot.nodes[d.id];
    if (!node || seen.has(d.id)) return undefined;
    seen.add(d.id);
    const hasChild = node.left !== null || node.right !== null;
    if (!hasChild && !snapshot.showNullSlots) return undefined;
    // Keep both slots so a single child stays on its own side.
    return [{ id: node.left }, { id: node.right }];
  };
  return hierarchy<Datum>({ id: snapshot.root }, children);
}

const SPRING = { type: 'spring', stiffness: 320, damping: 30 } as const;

/** Binary tree laid out with d3-hierarchy; nodes keyed by id so insertions and rotations animate. */
export function TreeRenderer({ snapshot, event, width, height }: RendererProps<'tree'>) {
  const allIds = Object.keys(snapshot.nodes);
  if (allIds.length === 0 || width <= 0 || height <= 0) {
    return (
      <div className="text-ink-muted text-sm" data-testid="tree-renderer">
        Empty tree
      </div>
    );
  }
  const inTree = new Set(reachable(snapshot));
  const detached = allIds.filter((id) => !inTree.has(id));
  const detachedRow = detached.length > 0 ? LABEL_ROW + R_MAX * 2 + 8 : 0;

  const positions = new Map<string, { x: number; y: number }>();
  const phantoms: { x: number; y: number }[] = [];
  const edges: { key: string; parent: string; child: string }[] = [];
  let r = R_MAX;
  if (snapshot.root !== null) {
    const root = buildHierarchy(snapshot);
    const layout = d3tree<Datum>().nodeSize([1, 1]);
    const laid = layout(root);
    const nodes = laid.descendants();
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const spanX = Math.max(1, maxX - minX);
    const availW = Math.max(1, width - R_MAX * 2);
    const availH = Math.max(1, height - detachedRow - LABEL_ROW - R_MAX * 2);
    const dx = Math.min(availW / spanX, 72);
    const dy = maxY === 0 ? 0 : Math.min(availH / maxY, 72);
    r = Math.max(R_MIN, Math.min(R_MAX, dx * 0.42));
    const offsetX = R_MAX + (availW - spanX * dx) / 2 - minX * dx;
    const offsetY = detachedRow + LABEL_ROW + R_MAX;
    const place = (n: HierarchyPointNode<Datum>) => ({
      x: offsetX + n.x * dx,
      y: offsetY + n.y * dy,
    });
    for (const n of nodes) {
      const p = place(n);
      if (n.data.id === null) phantoms.push(p);
      else positions.set(n.data.id, p);
      if (n.data.id !== null && n.parent && n.parent.data.id !== null) {
        edges.push({
          key: `${n.parent.data.id}>${n.data.id}`,
          parent: n.parent.data.id,
          child: n.data.id,
        });
      }
    }
  }
  detached.forEach((id, i) => {
    positions.set(id, { x: R_MAX + 8 + i * (R_MAX * 2 + 14), y: LABEL_ROW + R_MAX });
  });

  const nodeTokens = new Map<string, StateToken>();
  for (const id of snapshot.visited) nodeTokens.set(id, 'visited');
  for (const h of snapshot.highlights) for (const id of h.ids) nodeTokens.set(id, h.style);
  const edgeTokens = new Map<string, StateToken>();
  for (const h of snapshot.edgeHighlights)
    for (const [a, b] of h.edges) edgeTokens.set(`${a}>${b}`, h.style);
  if (event) {
    if (event.type === 'createNode' || event.type === 'setNodeValue' || event.type === 'visit') {
      nodeTokens.set(event.id, 'active');
    }
    if (event.type === 'setChild' && event.child !== null)
      edgeTokens.set(`${event.parent}>${event.child}`, 'active');
    if (event.type === 'rotate') nodeTokens.set(event.pivot, 'swap');
  }

  const pointersByNode = new Map<string, string[]>();
  for (const [name, id] of Object.entries(snapshot.pointers)) {
    const list = pointersByNode.get(id) ?? [];
    list.push(name);
    pointersByNode.set(id, list);
  }
  const fontSize = r >= 16 ? 13 : 11;

  return (
    <div className="relative select-none" style={{ width, height }} data-testid="tree-renderer">
      <svg width={width} height={height} className="absolute inset-0">
        {edges.map((e) => {
          const a = positions.get(e.parent);
          const b = positions.get(e.child);
          if (!a || !b) return null;
          const token = edgeTokens.get(e.key) ?? 'default';
          return (
            <motion.line
              key={e.key}
              data-testid="edge"
              initial={false}
              animate={{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
              transition={SPRING}
              stroke={stateColor(token)}
              strokeWidth={token === 'default' ? 1.5 : 3}
            />
          );
        })}
        {snapshot.showNullSlots &&
          phantoms.map((p, i) => (
            <circle
              key={`slot${i}`}
              cx={p.x}
              cy={p.y}
              r={r * 0.6}
              fill="none"
              stroke="var(--color-state-muted)"
              strokeDasharray="3 3"
              data-testid="null-slot"
            />
          ))}
        {allIds.map((id) => {
          const p = positions.get(id);
          if (!p) return null;
          const token = nodeTokens.get(id) ?? 'default';
          const colored = token !== 'default';
          const node = snapshot.nodes[id];
          const names = pointersByNode.get(id);
          const metaText = node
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
              transition={SPRING}
            >
              <circle
                r={r}
                fill={colored ? stateColor(token) : 'var(--color-surface-alt)'}
                stroke={colored ? stateColor(token) : 'var(--color-state-default)'}
                strokeWidth={2}
                style={{ transition: 'fill 150ms, stroke 150ms' }}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={fontSize}
                fontFamily="ui-monospace, monospace"
                fill={colored ? stateInk(token) : 'var(--color-ink)'}
              >
                {String(node?.value ?? '')}
              </text>
              {metaText && (
                <text
                  x={r + 3}
                  y={-r + 4}
                  fontSize={10}
                  fill="var(--color-ink-muted)"
                  data-testid="meta"
                >
                  {metaText}
                </text>
              )}
              {names && (
                <text
                  y={-r - 6}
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
      {detached.length > 0 && (
        <span className="text-ink-muted absolute text-[11px]" style={{ left: 8, top: 4 }}>
          detached
        </span>
      )}
    </div>
  );
}
