import { generateGraph } from '@/algorithms/graphs/generate';
import { adjacency, rootAt } from '@/algorithms/graphs/treeShape';
import type { GraphInput } from '@/algorithms/graphs/input';
import type { GraphSpec } from '@/engine/reducers/graph';
import { graphSchema } from '@/algorithms/graphs/input';
import type { InputSchema } from '@/engine/registry';

/* ------------------------------------------------------- shared tree plumbing */

export const MIS_SIZE = { min: 5, max: 12, default: 9 };
export const DIAMETER_SIZE = { min: 5, max: 14, default: 11 };

export function treeSchema(size: { min: number; max: number; default: number }): InputSchema {
  return graphSchema({ kinds: ['tree'], size });
}

/** Node ids in the spec's order. */
function ids(spec: GraphSpec): string[] {
  return spec.nodes.map((n) => n.id);
}

/** Undirected edges as index pairs, self-loops dropped. */
function edgePairs(spec: GraphSpec): [number, number][] {
  const index = new Map(ids(spec).map((id, i) => [id, i]));
  const pairs: [number, number][] = [];
  for (const e of spec.edges) {
    const a = index.get(e.from);
    const b = index.get(e.to);
    if (a === undefined || b === undefined || a === b) continue;
    pairs.push([a, b]);
  }
  return pairs;
}

/** Draws trees until one reaches the case the page is about; the last draw is used regardless. */
function drawTree(
  seed: number,
  size: number,
  interesting: (spec: GraphSpec) => boolean,
): GraphInput {
  let graph = generateGraph('tree', seed, size);
  for (let attempt = 0; attempt < 200; attempt++) {
    graph = generateGraph('tree', seed * 211 + attempt, size);
    if (interesting(graph)) break;
  }
  return { graph, graphKind: 'tree', graphSize: size };
}

/* ------------------------------------------------ maximum independent set */

/**
 * The largest set of nodes with no edge between two of them, found by trying every subset.
 * Written from the definition of independence, which is what the page's recurrence has to agree
 * with. Exponential on purpose: it is the thing the DP replaces.
 */
export function referenceMis(spec: GraphSpec): number {
  const n = spec.nodes.length;
  if (n === 0) return 0;
  if (n > 20) throw new RangeError('reference enumerates subsets; keep the tree small');
  const pairs = edgePairs(spec);
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    let ok = true;
    for (const [a, b] of pairs) {
      if ((mask >> a) & 1 && (mask >> b) & 1) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    let size = 0;
    for (let i = 0; i < n; i++) size += (mask >> i) & 1;
    if (size > best) best = size;
  }
  return best;
}

/** Whether a set of node ids is independent: no edge joins two of its members. */
export function isIndependent(spec: GraphSpec, chosen: readonly string[]): boolean {
  const set = new Set(chosen);
  for (const e of spec.edges) if (set.has(e.from) && set.has(e.to) && e.from !== e.to) return false;
  return true;
}

/**
 * Per node, the largest independent set inside that node's subtree with the node in it (`take`)
 * and without it (`skip`) — both by enumerating the subtree's subsets. The page computes the same
 * two numbers by a recurrence; nothing here knows about that recurrence.
 */
export function referenceTakeSkip(
  spec: GraphSpec,
  root: string,
): Map<string, { take: number; skip: number }> {
  const rooted = rootAt(spec, root);
  const order = ids(spec);
  const index = new Map(order.map((id, i) => [id, i]));
  const pairs = edgePairs(spec);
  const subtree = new Map<string, string[]>();
  for (const v of [...rooted.order].reverse()) {
    const below = [v];
    for (const c of rooted.children.get(v) ?? []) below.push(...(subtree.get(c) ?? []));
    subtree.set(v, below);
  }
  const answer = new Map<string, { take: number; skip: number }>();
  for (const v of rooted.order) {
    const members = subtree.get(v) ?? [v];
    const bits = members.map((id) => index.get(id) ?? 0);
    const self = index.get(v) ?? 0;
    let take = -1;
    let skip = -1;
    for (let mask = 0; mask < 1 << bits.length; mask++) {
      let chosen = 0;
      for (let i = 0; i < bits.length; i++) if ((mask >> i) & 1) chosen |= 1 << (bits[i] ?? 0);
      let ok = true;
      for (const [a, b] of pairs) {
        if ((chosen >> a) & 1 && (chosen >> b) & 1) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      let size = 0;
      for (let i = 0; i < bits.length; i++) size += (mask >> i) & 1;
      if ((chosen >> self) & 1) take = Math.max(take, size);
      else skip = Math.max(skip, size);
    }
    answer.set(v, { take, skip });
  }
  return answer;
}

/** Leaves of the tree as rooted at its first node: nodes with no children. */
export function leafCount(spec: GraphSpec): number {
  const adj = adjacency(spec);
  if (spec.nodes.length <= 2) return spec.nodes.length;
  return ids(spec).filter((id) => (adj.get(id) ?? []).length === 1).length;
}

/**
 * A tree where the answer is more than "every leaf".
 *
 * A star, or any shallow bushy tree, has the leaves themselves as its largest independent set, so
 * the recurrence never has to weigh a node against its children — the page shows nothing. Needing
 * strictly more than the leaves forces at least one internal node into the answer, and a depth of
 * three or more gives the second pass somewhere to go.
 */
export function generateMisTree(seed: number): GraphInput {
  return drawTree(seed, MIS_SIZE.default, (spec) => {
    const root = spec.nodes[0]?.id;
    if (root === undefined) return false;
    const rooted = rootAt(spec, root);
    const deep = Math.max(...[...rooted.depth.values()]) >= 3;
    return deep && referenceMis(spec) > leafCount(spec);
  });
}

/* ---------------------------------------------------------- tree diameter */

/** Distances from one node, by breadth-first search. */
function distancesFrom(spec: GraphSpec, from: string): Map<string, number> {
  const adj = adjacency(spec);
  const dist = new Map<string, number>([[from, 0]]);
  const queue = [from];
  for (const u of queue)
    for (const v of adj.get(u) ?? []) {
      if (dist.has(v)) continue;
      dist.set(v, (dist.get(u) ?? 0) + 1);
      queue.push(v);
    }
  return dist;
}

/**
 * The longest distance between any two nodes, measured by searching out from every node in turn.
 * That is the definition of a diameter; the page instead computes it in one pass with a
 * recurrence, and the two must agree.
 */
export function referenceDiameter(spec: GraphSpec): number {
  let best = 0;
  for (const node of spec.nodes)
    for (const d of distancesFrom(spec, node.id).values()) best = Math.max(best, d);
  return best;
}

/** Per node, the deepest node below it once the tree is rooted — measured, not recurred. */
export function referenceDepthBelow(spec: GraphSpec, root: string): Map<string, number> {
  const rooted = rootAt(spec, root);
  const below = new Map<string, string[]>();
  for (const v of [...rooted.order].reverse()) {
    const members = [v];
    for (const c of rooted.children.get(v) ?? []) members.push(...(below.get(c) ?? []));
    below.set(v, members);
  }
  const answer = new Map<string, number>();
  for (const v of rooted.order) {
    const dist = distancesFrom(spec, v);
    let deepest = 0;
    for (const u of below.get(v) ?? []) deepest = Math.max(deepest, dist.get(u) ?? 0);
    answer.set(v, deepest);
  }
  return answer;
}

/**
 * A tree whose longest path turns a corner.
 *
 * If the diameter runs straight down from the root, the "best two children" step never fires: one
 * branch answers the whole question and the page is a depth calculation. Requiring the winning
 * node to join two different children, and the path to be at least four edges long, puts the
 * combination on screen.
 */
export function generateDiameterTree(seed: number): GraphInput {
  return drawTree(seed, DIAMETER_SIZE.default, (spec) => {
    const root = spec.nodes[0]?.id;
    if (root === undefined) return false;
    const diameter = referenceDiameter(spec);
    if (diameter < 4) return false;
    const rooted = rootAt(spec, root);
    const depth = referenceDepthBelow(spec, root);
    // The peak is the node the longest path passes through at its highest point. It joins two
    // children exactly when two branches below it are needed to make up the diameter.
    for (const v of rooted.order) {
      const branches = (rooted.children.get(v) ?? [])
        .map((c) => (depth.get(c) ?? 0) + 1)
        .sort((a, b) => b - a);
      if (branches.length < 2) continue;
      if ((branches[0] ?? 0) + (branches[1] ?? 0) === diameter) return true;
    }
    return false;
  });
}
