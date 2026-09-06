import type { GraphTracer } from '@/engine/tracer';
import { isLeaf, leavesOf, levelOf, nodeIdsOf, nodeOf, type MultiwayTree } from './multiwayInput';

/**
 * Drawing a multi-way tree on the graph renderer.
 *
 * A graph node is a 16px circle with a 12px monospace label, so about four characters fit
 * inside one. `3,7` would just about go; `3,7,9` would not, and a B-tree of order five holding
 * `31,44,58,72` has no chance — and a node meta label, which is the other place text could go,
 * is a 2-4 character strip beside the circle that turns to mush when two neighbours use it.
 * So a circle here is one *key*, not one node, and the node a key belongs to is drawn instead
 * of written: the keys of one node sit on one level joined by a spine, and a child hangs from a
 * key that bounds it.
 *
 * Two things make the picture hold still. Horizontally, a key keeps the column of its rank in
 * the whole key set, which never changes. Vertically, a key sits at the height of its node
 * above the leaves, which changes only when the key is promoted by a split — so the tree grows
 * upward on screen exactly when it grows taller, which is the lesson these pages exist for.
 */

/** Edge roles. The renderer has no notion of them; they exist so each role keeps its own colour. */
export type EdgeRole = 'spine' | 'tree' | 'chain';

/** The colour of the spine that ties the keys of one node together. */
export const SPINE_STYLE = 'visited' as const;
/** The colour of the B+ tree's leaf chain. */
export const CHAIN_STYLE = 'path' as const;

interface Circle {
  key: number;
  level: number;
}
interface Wire {
  from: string;
  to: string;
  role: EdgeRole;
}

/** Rank of every key in the sorted key set: the column each key keeps for the whole run. */
export function columnsOf(values: readonly number[]): Map<number, number> {
  const out = new Map<number, number>();
  [...new Set(values)].sort((a, b) => a - b).forEach((key, rank) => out.set(key, rank));
  return out;
}

export class MultiwayDrawing {
  private readonly drawn = new Set<string>();
  private readonly wires = new Map<string, Wire>();
  private spineSignature = '';
  private chainSignature = '';

  constructor(
    private readonly t: GraphTracer,
    private readonly columns: Map<number, number>,
    /** Levels the finished tree will reach, so the drawing reserves the room it will need. */
    private readonly maxLevel: number,
  ) {}

  /** One circle per key per level: a B+ separator is a copy, and the copy gets its own circle. */
  circle(key: number, level: number): string {
    return `k${key}_${level}`;
  }

  /** The circles of one node's keys, for highlighting. */
  circlesOf(tree: MultiwayTree, id: number): string[] {
    const level = levelOf(tree, id);
    return nodeOf(tree, id).keys.map((key) => this.circle(key, level));
  }

  private column(key: number): number {
    return this.columns.get(key) ?? 0;
  }

  private position(key: number, level: number): { x: number; y: number } {
    const span = this.columns.size - 1;
    // Rounded, so a level that lands on 0.08 is not 0.07999999999999996 and outside the frame.
    const round = (value: number): number => Math.round(value * 1e4) / 1e4;
    return {
      x: round(span <= 0 ? 0.5 : 0.08 + (this.column(key) / span) * 0.84),
      y: round(this.maxLevel <= 0 ? 0.5 : 0.88 - (level / this.maxLevel) * 0.8),
    };
  }

  /** Everything the tree says should be on screen right now. */
  private wanted(tree: MultiwayTree): { circles: Map<string, Circle>; wires: Map<string, Wire> } {
    const circles = new Map<string, Circle>();
    const wires = new Map<string, Wire>();
    const level = new Map<number, number>();
    for (const id of nodeIdsOf(tree)) level.set(id, levelOf(tree, id));
    const levelOfNode = (id: number): number => level.get(id) ?? 0;

    for (const id of nodeIdsOf(tree)) {
      const node = nodeOf(tree, id);
      const depth = levelOfNode(id);
      for (const key of node.keys) circles.set(this.circle(key, depth), { key, level: depth });
      for (let i = 1; i < node.keys.length; i++) {
        const from = this.circle(node.keys[i - 1] ?? 0, depth);
        const to = this.circle(node.keys[i] ?? 0, depth);
        wires.set(`sp:${from}|${to}`, { from, to, role: 'spine' });
      }
      if (isLeaf(node)) continue;
      node.children.forEach((child, i) => {
        const childKeys = nodeOf(tree, child).keys;
        if (childKeys.length === 0) return;
        const centre = childKeys.reduce((sum, key) => sum + this.column(key), 0) / childKeys.length;
        // A child is bounded by the separator on its left, on its right, or both. It hangs from
        // whichever of those keys is nearer its own columns, so the line is short and its
        // direction says which side of the separator the child lives on.
        const bounds = [i - 1, i].filter((j) => j >= 0 && j < node.keys.length);
        const pick = bounds.reduce((best, j) =>
          Math.abs(this.column(node.keys[j] ?? 0) - centre) <
          Math.abs(this.column(node.keys[best] ?? 0) - centre)
            ? j
            : best,
        );
        const parentKey = node.keys[pick] ?? 0;
        const endpoint = childKeys.reduce((best, key) =>
          Math.abs(this.column(key) - this.column(parentKey)) <
          Math.abs(this.column(best) - this.column(parentKey))
            ? key
            : best,
        );
        const from = this.circle(parentKey, depth);
        const to = this.circle(endpoint, depth - 1);
        wires.set(`tr:${from}|${to}`, { from, to, role: 'tree' });
      });
    }

    if (tree.variant === 'bplus') {
      const seen = new Set<number>();
      let cursor: number | null = leavesOf(tree)[0] ?? null;
      while (cursor !== null && !seen.has(cursor)) {
        seen.add(cursor);
        const node: { keys: number[]; next: number | null } = nodeOf(tree, cursor);
        const next = node.next;
        if (next !== null && node.keys.length > 0) {
          const following = nodeOf(tree, next).keys;
          if (following.length > 0) {
            const from = this.circle(node.keys[node.keys.length - 1] ?? 0, 0);
            const to = this.circle(following[0] ?? 0, 0);
            wires.set(`ch:${from}|${to}`, { from, to, role: 'chain' });
          }
        }
        cursor = next;
      }
    }
    return { circles, wires };
  }

  private ids(role: EdgeRole): string[] {
    return [...this.wires.entries()].filter(([, w]) => w.role === role).map(([id]) => id);
  }

  /**
   * Brings the drawing up to date with the tree. Edges go before circles so nothing is ever
   * removed while an edge still hangs off it, and the spine and chain groups are re-sent
   * whenever they change, because a highlight group replaces the whole group for its style.
   */
  sync(tree: MultiwayTree, line: number): void {
    const want = this.wanted(tree);
    for (const id of [...this.wires.keys()]) {
      if (want.wires.has(id)) continue;
      this.wires.delete(id);
      this.t.line(line);
      this.t.removeEdge(id);
    }
    for (const id of [...this.drawn]) {
      if (want.circles.has(id)) continue;
      this.drawn.delete(id);
      this.t.line(line);
      this.t.removeNode(id);
    }
    for (const [id, circle] of want.circles) {
      if (this.drawn.has(id)) continue;
      this.drawn.add(id);
      this.t.line(line);
      this.t.addNode(id, String(circle.key), this.position(circle.key, circle.level));
    }
    for (const [id, wire] of want.wires) {
      if (this.wires.has(id)) continue;
      this.wires.set(id, wire);
      this.t.line(line);
      this.t.addEdge(id, wire.from, wire.to);
    }
    const spine = this.ids('spine');
    if (spine.join() !== this.spineSignature) {
      this.spineSignature = spine.join();
      this.t.line(line);
      this.t.highlightEdge(spine, SPINE_STYLE);
    }
    if (tree.variant !== 'bplus') return;
    const chain = this.ids('chain');
    if (chain.join() !== this.chainSignature) {
      this.chainSignature = chain.join();
      this.t.line(line);
      this.t.highlightEdge(chain, CHAIN_STYLE);
    }
  }

  /** The chain edge joining two leaves, for a scan that wants to light the link it followed. */
  chainEdge(fromKey: number, toKey: number): string {
    return `ch:${this.circle(fromKey, 0)}|${this.circle(toKey, 0)}`;
  }
}
