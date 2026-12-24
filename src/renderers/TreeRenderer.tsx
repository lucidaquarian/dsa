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
/** Room under the bottom row for the meta label drawn beneath each node. */
const META_ROW = 15;
/** Fixed spacing for subtrees that are not yet part of the main tree. */
const DX_LOOSE = R_MAX * 2 + 14;
const DY_LOOSE = R_MAX * 2 + 6;

/**
 * `skip` holds nodes laid out somewhere else already — a child in the main tree, when a node
 * above it has been created but not yet made the root. Such a child is left as an empty slot
 * rather than placed twice.
 */
function buildHierarchy(
  snapshot: TreeSnapshot,
  rootId: string | null = snapshot.root,
  skip?: ReadonlySet<string>,
) {
  const seen = new Set<string>();
  const keep = (id: string | null): string | null => (id !== null && skip?.has(id) ? null : id);
  const children = (d: Datum): Datum[] | undefined => {
    if (d.id === null) return undefined;
    const node = snapshot.nodes[d.id];
    if (!node || seen.has(d.id)) return undefined;
    seen.add(d.id);
    const hasChild = node.left !== null || node.right !== null;
    if (!hasChild && !snapshot.showNullSlots) return undefined;
    // Keep both slots so a single child stays on its own side.
    return [{ id: keep(node.left) }, { id: keep(node.right) }];
  };
  return hierarchy<Datum>({ id: rootId }, children);
}

const SPRING = { type: 'spring', stiffness: 320, damping: 30 } as const;

/** Binary tree laid out with d3-hierarchy; nodes keyed by id so insertions and rotations animate. */
export function TreeRenderer({ snapshot, event, width, height }: RendererProps<'tree'>) {
  const allIds = Object.keys(snapshot.nodes);
  if (allIds.length === 0 || width <= 0 || height <= 0) {
    return (
      <div className="text-ink-muted text-[15px]" data-testid="tree-renderer">
        Empty tree
      </div>
    );
  }
  const inTree = new Set(reachable(snapshot));
  const detached = allIds.filter((id) => !inTree.has(id));
  /**
   * Nodes off the main tree are drawn as the subtrees they are, not as loose circles. A page
   * that builds a tree bottom-up — Huffman, an expression tree — holds several finished
   * subtrees at once, and flattening them into a row hides the very structure it just built.
   */
  const hasParent = new Set<string>();
  for (const node of Object.values(snapshot.nodes)) {
    if (node.left !== null) hasParent.add(node.left);
    if (node.right !== null) hasParent.add(node.right);
  }
  const detachedLaid = detached
    .filter((id) => !hasParent.has(id))
    .map((id) => d3tree<Datum>().nodeSize([1, 1])(buildHierarchy(snapshot, id, inTree)));
  const detachedDepth = Math.max(
    0,
    ...detachedLaid.flatMap((laid) => laid.descendants().map((n) => n.y)),
  );
  const detachedRow = detached.length > 0 ? LABEL_ROW + (detachedDepth + 1) * DY_LOOSE + 8 : 0;

  // Only pages that label their nodes pay for the label row under the deepest one.
  const hasMeta = Object.values(snapshot.nodes).some((node) => Object.keys(node.meta).length > 0);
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
    const availH = Math.max(
      1,
      height - detachedRow - LABEL_ROW - R_MAX * 2 - (hasMeta ? META_ROW : 0),
    );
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
  let loose = R_MAX + 8;
  for (const laid of detachedLaid) {
    const nodes = laid.descendants();
    const xs = nodes.map((n) => n.x);
    const minX = Math.min(...xs);
    const offsetX = loose - minX * DX_LOOSE;
    for (const n of nodes) {
      const p = { x: offsetX + n.x * DX_LOOSE, y: LABEL_ROW + R_MAX + n.y * DY_LOOSE };
      if (n.data.id === null) phantoms.push(p);
      else positions.set(n.data.id, p);
      if (n.data.id !== null && n.parent && n.parent.data.id !== null)
        edges.push({
          key: `${n.parent.data.id}>${n.data.id}`,
          parent: n.parent.data.id,
          child: n.data.id,
        });
    }
    loose += (Math.max(...xs) - minX) * DX_LOOSE + DX_LOOSE;
  }
  // A detached cycle has no root to lay out from, so anything still unplaced goes in a row.
  for (const id of detached) {
    if (positions.has(id)) continue;
    positions.set(id, { x: loose, y: LABEL_ROW + R_MAX });
    loose += DX_LOOSE;
  }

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
              {/*
                The halo a visited node wears, outside the circle rather than inside it, where it
                would crowd the value. Blue against purple is ΔE 39 for normal vision and 2.7 for
                a deuteranope, and on a traversal those two are the node in hand and the nodes
                already done — the pair the page is about. `GraphRenderer` has rung its nodes
                since the palette work; a tree traversal was still leaning on the hue alone.
              */}
              {token === 'visited' && (
                <circle
                  r={r + 3}
                  fill="none"
                  stroke={stateColor(token)}
                  strokeWidth={1.5}
                  data-testid="visited-halo"
                />
              )}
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
              {/*
                Centred under the node rather than off its right shoulder: a page that labels
                every node put each label in its right-hand neighbour's lap, and the sibling's
                numbers were the ones that became unreadable. Under the node the label is only
                ever as wide as its own slot.
              */}
              {metaText && (
                <text
                  y={r + 11}
                  textAnchor="middle"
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
