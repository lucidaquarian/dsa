import type { InputSchema } from '@/engine/registry';
import type { GraphSpec } from '@/engine/reducers/graph';

export type EdgeKind = 'undirected' | 'directed' | 'weighted' | 'multigraph' | 'self-loop';

export const EDGE_KINDS: EdgeKind[] = [
  'undirected',
  'directed',
  'weighted',
  'multigraph',
  'self-loop',
];

export interface EdgeKindInput {
  kind: EdgeKind;
}

export const edgeKindSchema: InputSchema = {
  fields: [
    { kind: 'select', key: 'kind', label: 'Edge kind', options: EDGE_KINDS, default: 'undirected' },
  ],
};

const NODES = [
  { id: 'n0', label: 'A', pos: { x: 0.2, y: 0.28 } },
  { id: 'n1', label: 'B', pos: { x: 0.5, y: 0.16 } },
  { id: 'n2', label: 'C', pos: { x: 0.8, y: 0.34 } },
  { id: 'n3', label: 'D', pos: { x: 0.68, y: 0.76 } },
  { id: 'n4', label: 'E', pos: { x: 0.28, y: 0.7 } },
];

/**
 * The same five nodes under every kind, so what changes between them is only the edges and what
 * the adjacency list has to record. Each case keeps the awkward feature it is there to show:
 * the multigraph has two edges between one pair, and the self-loop case has one on A.
 */
export function graphForKind(kind: EdgeKind): GraphSpec {
  const nodes = NODES.map((n) => ({ ...n }));
  switch (kind) {
    case 'directed':
      return {
        directed: true,
        weighted: false,
        nodes,
        // B and C point at each other, which an undirected drawing could not tell from one edge.
        edges: [
          { from: 'n0', to: 'n1' },
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n1' },
          { from: 'n2', to: 'n3' },
          { from: 'n4', to: 'n0' },
        ],
      };
    case 'weighted':
      return {
        directed: false,
        weighted: true,
        nodes,
        edges: [
          { from: 'n0', to: 'n1', weight: 4 },
          { from: 'n1', to: 'n2', weight: 7 },
          { from: 'n2', to: 'n3', weight: 2 },
          { from: 'n3', to: 'n4', weight: 9 },
          { from: 'n4', to: 'n0', weight: 5 },
        ],
      };
    case 'multigraph':
      return {
        directed: false,
        weighted: false,
        nodes,
        edges: [
          { from: 'n0', to: 'n1' },
          { from: 'n0', to: 'n1' },
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n3' },
          { from: 'n3', to: 'n4' },
        ],
      };
    case 'self-loop':
      return {
        directed: false,
        weighted: false,
        nodes,
        edges: [
          { from: 'n0', to: 'n0' },
          { from: 'n0', to: 'n1' },
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n3' },
          { from: 'n3', to: 'n4' },
        ],
      };
    default:
      return {
        directed: false,
        weighted: false,
        nodes,
        edges: [
          { from: 'n0', to: 'n1' },
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n3' },
          { from: 'n3', to: 'n4' },
          { from: 'n4', to: 'n0' },
        ],
      };
  }
}

export function generateEdgeKindInput(seed: number): EdgeKindInput {
  return { kind: EDGE_KINDS[seed % EDGE_KINDS.length] ?? 'undirected' };
}

/**
 * The adjacency list the definitions call for, built straight from the edge list: an undirected
 * edge is recorded at both ends, a directed one only at its tail, and a self-loop is recorded
 * once at its own node even though it contributes two to that node's undirected degree.
 */
export function referenceAdjacency(spec: GraphSpec): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const node of spec.nodes) out[node.id] = [];
  for (const edge of spec.edges) {
    out[edge.from]?.push(edge.to);
    if (!spec.directed && edge.from !== edge.to) out[edge.to]?.push(edge.from);
  }
  return out;
}

/** Undirected degree, counting a loop twice — the convention the handshake lemma needs. */
export function referenceDegrees(spec: GraphSpec): Record<string, number> {
  const out: Record<string, number> = {};
  for (const node of spec.nodes) out[node.id] = 0;
  for (const edge of spec.edges) {
    out[edge.from] = (out[edge.from] ?? 0) + (edge.from === edge.to ? 2 : 1);
    if (edge.from !== edge.to) out[edge.to] = (out[edge.to] ?? 0) + 1;
  }
  return out;
}

/** Out-degree and in-degree, which is what a directed graph has instead of one degree. */
export function referenceInOut(spec: GraphSpec): {
  out: Record<string, number>;
  in: Record<string, number>;
} {
  const outDeg: Record<string, number> = {};
  const inDeg: Record<string, number> = {};
  for (const node of spec.nodes) {
    outDeg[node.id] = 0;
    inDeg[node.id] = 0;
  }
  for (const edge of spec.edges) {
    outDeg[edge.from] = (outDeg[edge.from] ?? 0) + 1;
    inDeg[edge.to] = (inDeg[edge.to] ?? 0) + 1;
  }
  return { out: outDeg, in: inDeg };
}
