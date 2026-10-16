import { plural } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  generatePersistent,
  LEAVES,
  persistentSchema,
  updatesOf,
  versionArrays,
  type PersistentInput,
} from './persistentInput';

const source = `function update(node: Node, lo: number, hi: number, at: number, value: number): Node {
  if (lo === hi) return { sum: value, left: null, right: null };
  const mid = Math.floor((lo + hi) / 2);
  const left = at <= mid ? update(node.left, lo, mid, at, value) : node.left;
  const right = at > mid ? update(node.right, mid + 1, hi, at, value) : node.right;
  return { sum: left.sum + right.sum, left, right };
}
`;

/** Heap numbering: node 1 is the root, node k has children 2k and 2k + 1, leaves are 4..7. */
const LEAF_OF = (index: number): number => LEAVES + index;
const DEPTH_OF = (node: number): number => Math.floor(Math.log2(node));
const OFFSET_OF = (node: number): number => node - 2 ** DEPTH_OF(node);

/**
 * One tree shape, with a version's copy of a node placed just to the right of the original. A
 * band per version was the first attempt and read badly: versions one and two hold three nodes
 * each, so their bands were nearly empty and every shared edge shot across the canvas. Side by
 * side, a node with three copies is visibly a node that changed three times, and a node drawn
 * once is one that every version still shares.
 */
const COLUMNS: Record<number, number[]> = {
  0: [0.42],
  1: [0.22, 0.7],
  2: [0.1, 0.34, 0.58, 0.82],
};

function place(version: number, node: number): { x: number; y: number } {
  const depth = DEPTH_OF(node);
  return {
    x: (COLUMNS[depth]?.[OFFSET_OF(node)] ?? 0.5) + version * 0.05,
    y: 0.15 + depth * 0.32,
  };
}

export const persistentSegmentTree = defineAlgorithm({
  id: 'persistent-segment-tree',
  name: 'Persistent segment tree',
  category: 'tree',
  structure: 'graph',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n + k log n)',
  },
  tags: ['persistence', 'structural-sharing', 'segment-tree', 'versions'],
  source: { ts: source },
  inputSchema: persistentSchema,
  generateInput: (seed) => generatePersistent(seed),
  run(input: PersistentInput) {
    const arrays = versionArrays(input);
    const updates = updatesOf(input);
    // sums[v][node] is the sum node holds in version v; owner[v][node] is the version whose copy
    // of that node version v actually points at, which is what sharing means.
    const sums: number[][] = [];
    const owner: number[][] = [];
    for (let v = 0; v < arrays.length; v++) {
      const sum = Array.from({ length: 2 * LEAVES }, () => 0);
      for (let i = 0; i < LEAVES; i++) sum[LEAF_OF(i)] = arrays[v]?.[i] ?? 0;
      for (let node = LEAVES - 1; node >= 1; node--) {
        sum[node] = (sum[node * 2] ?? 0) + (sum[node * 2 + 1] ?? 0);
      }
      sums.push(sum);
      owner.push(
        Array.from({ length: 2 * LEAVES }, (_, node) => {
          if (v === 0 || node === 0) return 0;
          const path = new Set<number>();
          for (let at = LEAF_OF(updates[v - 1]?.at ?? 0); at >= 1; at = Math.floor(at / 2)) {
            path.add(at);
          }
          return path.has(node) ? v : (owner[v - 1]?.[node] ?? 0);
        }),
      );
    }

    const id = (version: number, node: number): string => `v${String(version)}n${String(node)}`;
    const spec: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: Array.from({ length: 2 * LEAVES - 1 }, (_, k) => k + 1).map((node) => ({
        id: id(0, node),
        label: String(sums[0]?.[node] ?? 0),
        pos: place(0, node),
      })),
      edges: Array.from({ length: LEAVES - 1 }, (_, k) => k + 1).flatMap((node) => [
        { from: id(0, node), to: id(0, node * 2) },
        { from: id(0, node), to: id(0, node * 2 + 1) },
      ]),
    };
    const t = GraphTracer.fromSpec(spec);
    let created = 2 * LEAVES - 1;
    let edges = 0;

    t.line(2)
      .say(
        `A segment tree over ${plural(LEAVES, 'value')}: ${(arrays[0] ?? []).join(', ')}. ` +
          `Every node holds the sum of the leaves below it, so the root holds ` +
          `${String(sums[0]?.[1] ?? 0)}.`,
      )
      .highlightNode(
        Array.from({ length: 2 * LEAVES - 1 }, (_, k) => id(0, k + 1)),
        'visited',
      );

    // One phase per version, which is what the page is about: the axis says where each version's
    // copied path begins. Version 0 is the single opening step and needs no label of its own.
    // Each note trails the step that sets its version's picture rather than riding it, because
    // `phaseTicks` puts its tick on the note's own step and a note changes nothing: a note that
    // led would mark the step before, still carrying the previous version's highlight.
    for (let v = 1; v < arrays.length; v++) {
      const update = updates[v - 1] ?? { at: 0, value: 1 };
      const path: number[] = [];
      for (let at = LEAF_OF(update.at); at >= 1; at = Math.floor(at / 2)) path.unshift(at);
      t.line(1)
        .say(
          `Version ${String(v)}: set index ${String(update.at)} to ${String(update.value)}. ` +
            `Only the ${plural(path.length, 'node')} on the path from the root to that leaf can ` +
            `change, so only those are copied. Everything else is pointed at where it already is.`,
        )
        .highlightNode([], 'visited');
      t.phase(`version ${String(v)}`);
      // The recursion returns the new nodes from the bottom up: the leaf on line 2, then each
      // ancestor on line 6, which can only read `left.sum + right.sum` once the child below it
      // has already come back. Walking `path` root-first would show the new root before the
      // value it is built from exists.
      for (const node of [...path].reverse()) {
        const value = sums[v]?.[node] ?? 0;
        t.line(node === LEAF_OF(update.at) ? 2 : 6)
          .say(
            node === LEAF_OF(update.at)
              ? `A new leaf holding ${String(value)}.`
              : `A new node holding ${String(value)}: one child is new, the other is the old one.`,
          )
          .addNode(id(v, node), String(value), place(v, node));
        created++;
      }
      for (const node of path) {
        if (node >= LEAVES) continue;
        for (const child of [node * 2, node * 2 + 1]) {
          const at = owner[v]?.[child] ?? 0;
          const shared = at !== v;
          t.line(shared ? (child % 2 === 0 ? 4 : 5) : 6)
            .say(
              shared
                ? `${String(sums[v]?.[node] ?? 0)}'s other child is version ${String(at)}'s ` +
                    `${String(sums[at]?.[child] ?? 0)}, reused exactly as it is.`
                : `and its new child.`,
            )
            .addEdge(`x${String(edges++)}`, id(v, node), id(at, child));
          t.highlightEdge([`x${String(edges - 1)}`], shared ? 'path' : 'found');
        }
      }
      t.line(6)
        .say(
          `Version ${String(v)} is ${(arrays[v] ?? []).join(', ')}, total ` +
            `${String(sums[v]?.[1] ?? 0)}, built from ${plural(path.length, 'new node')}.`,
        )
        .highlightNode(
          path.map((node) => id(v, node)),
          'found',
        );
    }

    // ---- the old version is still there --------------------------------------------------------
    t.highlightEdge([], 'path');
    t.highlightEdge([], 'found');
    t.line(6)
      .say(
        `Version 0 has not been touched: its root still holds ` +
          `${String(sums[0]?.[1] ?? 0)}, and every query it could answer before it can answer ` +
          `now. ${plural(created, 'node')} for ${plural(arrays.length, 'version')}, against the ` +
          `${String(arrays.length * (2 * LEAVES - 1))} a copy each would have cost — and the ` +
          `saving is log n per version rather than n.`,
      )
      .highlightNode([id(0, 1)], 'found');
    t.auxiliary('versions', 'map', {
      ...Object.fromEntries(arrays.map((a, v) => [`v${String(v)}`, a.join(',')])),
      nodes: created,
      copies: arrays.length * (2 * LEAVES - 1),
    });
    return t.finish();
  },
});
