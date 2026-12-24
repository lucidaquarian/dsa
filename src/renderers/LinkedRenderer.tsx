import { motion } from 'motion/react';
import { chainFrom, ROOT_POINTER } from '@/engine/reducers/linked';
import type { HighlightStyle } from '@/engine/trace';
import { stateColor, stateInk, type StateToken } from '@/theme/tokens';
import type { RendererProps } from './types';

const BOX_W = 56;
const BOX_H = 36;
const MIN_BOX_W = 30;
const GAP = 44;
const MIN_GAP = 22;
const LABEL_ROW = 26;
const DETACHED_GAP = 40;

interface Pos {
  x: number;
  y: number;
}

/** Nodes as boxes with arrows; horizontal for lists and queues, vertical for stacks. */
export function LinkedRenderer({ snapshot, event, width, height }: RendererProps<'linked'>) {
  const ids = Object.keys(snapshot.nodes);
  if (ids.length === 0 || width <= 0 || height <= 0) {
    return (
      <div className="text-ink-muted text-[15px]" data-testid="linked-renderer">
        Empty {snapshot.mode}
      </div>
    );
  }
  const root = snapshot.pointers[ROOT_POINTER[snapshot.mode]];
  const chain = snapshot.layout ?? chainFrom(snapshot, root);
  const inChain = new Set(chain);
  const detached = ids.filter((id) => !inChain.has(id));
  const vertical = snapshot.mode === 'stack';

  // Scale boxes to fit the longest row.
  const count = Math.max(chain.length, detached.length, 1);
  const available = vertical ? height - LABEL_ROW * 2 : width - LABEL_ROW;
  const scale = Math.min(1, available / (count * ((vertical ? BOX_H : BOX_W) + GAP)));
  const boxW = vertical ? BOX_W : Math.max(MIN_BOX_W, BOX_W * scale);
  const boxH = vertical ? Math.max(22, BOX_H * scale) : BOX_H;
  const gap = Math.max(MIN_GAP, GAP * scale);
  const step = vertical ? boxH + gap : boxW + gap;

  const positions = new Map<string, Pos>();
  const startX = LABEL_ROW;
  const startY = LABEL_ROW;
  chain.forEach((id, i) => {
    positions.set(
      id,
      vertical ? { x: startX + LABEL_ROW, y: startY + i * step } : { x: startX, y: startY + i * 0 },
    );
    if (!vertical) positions.set(id, { x: startX + i * step, y: startY });
  });
  const detachedY = vertical ? startY : startY + boxH + DETACHED_GAP + LABEL_ROW;
  const detachedX = vertical ? startX + LABEL_ROW + boxW + DETACHED_GAP : startX;
  detached.forEach((id, i) => {
    positions.set(
      id,
      vertical
        ? { x: detachedX, y: detachedY + i * step }
        : { x: detachedX + i * step, y: detachedY },
    );
  });

  const nodeTokens = new Map<string, StateToken>();
  for (const id of snapshot.visited) nodeTokens.set(id, 'visited');
  for (const h of snapshot.highlights) for (const id of h.ids) nodeTokens.set(id, h.style);
  const transientEdge = new Map<string, HighlightStyle>();
  if (event) {
    if (event.type === 'createNode' || event.type === 'setNodeValue')
      nodeTokens.set(event.id, 'active');
    if (event.type === 'visit') nodeTokens.set(event.id, 'active');
    if (event.type === 'link' && event.to !== null)
      transientEdge.set(`${event.from}>${event.to}`, 'active');
  }
  const edgeTokens = new Map<string, StateToken>();
  for (const h of snapshot.edgeHighlights)
    for (const [a, b] of h.edges) edgeTokens.set(`${a}>${b}`, h.style);
  for (const [k, v] of transientEdge) edgeTokens.set(k, v);

  const pointersByNode = new Map<string, string[]>();
  for (const [name, id] of Object.entries(snapshot.pointers)) {
    const list = pointersByNode.get(id) ?? [];
    list.push(name);
    pointersByNode.set(id, list);
  }

  const center = (p: Pos): Pos => ({ x: p.x + boxW / 2, y: p.y + boxH / 2 });
  const edges: { key: string; from: Pos; to: Pos; token: StateToken; back: boolean }[] = [];
  for (const id of ids) {
    const to = snapshot.next[id];
    if (!to) continue;
    const a = positions.get(id);
    const b = positions.get(to);
    if (!a || !b) continue;
    const forward = vertical ? b.y > a.y : b.x > a.x;
    edges.push({
      key: `${id}>${to}`,
      from: a,
      to: b,
      token: edgeTokens.get(`${id}>${to}`) ?? 'default',
      back: !forward,
    });
  }
  const lastInChain = chain.length > 0 ? chain[chain.length - 1] : undefined;
  const nullAfter =
    lastInChain !== undefined && !snapshot.circular && snapshot.next[lastInChain] === null
      ? lastInChain
      : undefined;
  const nullPos = nullAfter ? positions.get(nullAfter) : undefined;
  const fontSize = boxW >= 44 ? 13 : 11;

  return (
    <div className="relative select-none" style={{ width, height }} data-testid="linked-renderer">
      <svg className="pointer-events-none absolute inset-0" width={width} height={height}>
        <defs>
          {(
            [
              'default',
              'active',
              'path',
              'compare',
              'swap',
              'visited',
              'found',
              'error',
              'muted',
              'sorted',
            ] as StateToken[]
          ).map((t) => (
            <marker
              key={t}
              id={`arrow-${t}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={stateColor(t)} />
            </marker>
          ))}
        </defs>
        {edges.map((e) => {
          const a = center(e.from);
          const b = center(e.to);
          const color = stateColor(e.token);
          if (e.back) {
            // Loop below (or beside) the row for backward links such as circular lists.
            const off = vertical ? boxW / 2 + 18 : boxH / 2 + 18;
            const d = vertical
              ? `M${a.x + boxW / 2},${a.y} C${a.x + off + 30},${a.y} ${b.x + off + 30},${b.y} ${b.x + boxW / 2 + 2},${b.y}`
              : `M${a.x},${a.y + boxH / 2} C${a.x},${a.y + off + 30} ${b.x},${b.y + off + 30} ${b.x},${b.y + boxH / 2 + 2}`;
            return (
              <path
                key={e.key}
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={2}
                markerEnd={`url(#arrow-${e.token})`}
              />
            );
          }
          const x1 = vertical ? a.x : a.x + boxW / 2;
          const y1 = vertical ? a.y + boxH / 2 : a.y;
          const x2 = vertical ? b.x : b.x - boxW / 2;
          const y2 = vertical ? b.y - boxH / 2 : b.y;
          return (
            <g key={e.key}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={color}
                strokeWidth={2}
                markerEnd={`url(#arrow-${e.token})`}
              />
              {snapshot.doubly && (
                <line
                  x1={vertical ? x2 + 6 : x2}
                  y1={vertical ? y2 : y2 + 6}
                  x2={vertical ? x1 + 6 : x1}
                  y2={vertical ? y1 : y1 + 6}
                  stroke={color}
                  strokeWidth={2}
                  markerEnd={`url(#arrow-${e.token})`}
                />
              )}
            </g>
          );
        })}
        {nullPos && (
          <text
            x={vertical ? nullPos.x + boxW / 2 : nullPos.x + boxW + gap / 2}
            y={vertical ? nullPos.y + boxH + gap / 2 + 5 : nullPos.y + boxH / 2 + 5}
            textAnchor="middle"
            fontSize={14}
            fill="var(--color-ink-muted)"
          >
            ∅
          </text>
        )}
      </svg>

      {ids.map((id) => {
        const pos = positions.get(id);
        if (!pos) return null;
        const token = nodeTokens.get(id) ?? 'default';
        const colored = token !== 'default';
        const node = snapshot.nodes[id];
        const names = pointersByNode.get(id);
        return (
          <motion.div
            key={id}
            layout
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            data-testid="node"
            data-node-id={id}
            data-state={token}
            className="absolute flex items-center justify-center rounded-[3px] border-2 font-mono tabular-nums"
            style={{
              left: pos.x,
              top: pos.y,
              width: boxW,
              height: boxH,
              fontSize,
              borderColor: colored ? stateColor(token) : 'var(--color-state-default)',
              background: colored ? stateColor(token) : 'var(--color-surface-alt)',
              color: colored ? stateInk(token) : 'var(--color-ink)',
              transition: 'background-color 150ms, border-color 150ms',
            }}
          >
            {/* The same halo a visited node wears on a graph and a tree, drawn on a box: a ring
                outside the border with the ground showing through between them, so the shape
                survives when the hue does not. */}
            {token === 'visited' && (
              <span
                className="pointer-events-none absolute -inset-[3px] rounded-[3px]"
                style={{ boxShadow: `0 0 0 1.5px ${stateColor(token)}` }}
                data-testid="visited-halo"
                aria-hidden="true"
              />
            )}
            {String(node?.value ?? '')}
            {names && (
              <span
                className="absolute text-[11px] leading-tight font-semibold whitespace-nowrap"
                style={
                  vertical
                    ? { right: boxW + 6, top: boxH / 2 - 8, color: stateColor('pointer') }
                    : {
                        left: 0,
                        right: 0,
                        top: -LABEL_ROW + 6,
                        textAlign: 'center',
                        color: stateColor('pointer'),
                      }
                }
              >
                {vertical ? (
                  `${names.join(',')} ▶`
                ) : (
                  <>
                    {names.join(',')}
                    <br />▼
                  </>
                )}
              </span>
            )}
          </motion.div>
        );
      })}
      {detached.length > 0 && (
        <span
          className="text-ink-muted absolute text-[11px]"
          style={
            vertical
              ? { left: detachedX, top: startY - LABEL_ROW + 6 }
              : { left: detachedX, top: detachedY - LABEL_ROW + 6 }
          }
        >
          detached
        </span>
      )}
    </div>
  );
}
