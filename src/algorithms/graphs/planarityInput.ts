import type { GraphSpec } from '@/engine/reducers/graph';

const ring = (count: number, radius: number, cy = 0.5): { x: number; y: number }[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
    return { x: 0.5 + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });

const undirected = (nodes: GraphSpec['nodes'], pairs: [number, number][]): GraphSpec => ({
  directed: false,
  weighted: false,
  nodes,
  edges: pairs.map(([a, b]) => ({
    from: nodes[a]?.id ?? '',
    to: nodes[b]?.id ?? '',
  })),
});

function k5(): GraphSpec {
  const pos = ring(5, 0.38);
  const nodes = pos.map((p, i) => ({ id: `n${String(i)}`, label: String(i + 1), pos: p }));
  const pairs: [number, number][] = [];
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) pairs.push([a, b]);
  return undirected(nodes, pairs);
}

const SIDE_Y = [0.18, 0.5, 0.82];

function k33(extra: boolean): GraphSpec {
  const left = SIDE_Y.map((y, i) => ({
    id: `l${String(i)}`,
    label: 'ABC'[i] ?? 'A',
    pos: { x: 0.2, y },
  }));
  const right = SIDE_Y.map((y, i) => ({
    id: `r${String(i)}`,
    label: 'DEF'[i] ?? 'D',
    pos: { x: 0.8, y },
  }));
  const nodes = [...left, ...right];
  const edges: GraphSpec['edges'] = [];
  for (let a = 0; a < 3; a++) {
    for (let b = 0; b < 3; b++) {
      if (extra && a === 0 && b === 0) continue;
      edges.push({ from: `l${String(a)}`, to: `r${String(b)}` });
    }
  }
  if (!extra) return { directed: false, weighted: false, nodes, edges };
  // One edge cut in half by a new node of degree two. The graph is no longer K3,3 and no edge
  // count gives it away, but it is the same obstruction wearing one more vertex.
  const mid = { id: 's0', label: 'S', pos: { x: 0.5, y: 0.09 } };
  return {
    directed: false,
    weighted: false,
    nodes: [...nodes, mid],
    edges: [...edges, { from: 'l0', to: 's0' }, { from: 's0', to: 'r0' }],
  };
}

function cube(): GraphSpec {
  const outer = [
    { x: 0.1, y: 0.1 },
    { x: 0.9, y: 0.1 },
    { x: 0.9, y: 0.9 },
    { x: 0.1, y: 0.9 },
  ];
  const inner = [
    { x: 0.35, y: 0.35 },
    { x: 0.65, y: 0.35 },
    { x: 0.65, y: 0.65 },
    { x: 0.35, y: 0.65 },
  ];
  const nodes = [...outer, ...inner].map((p, i) => ({
    id: `n${String(i)}`,
    label: String(i + 1),
    pos: p,
  }));
  const pairs: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  return undirected(nodes, pairs);
}

function petersen(): GraphSpec {
  const outer = ring(5, 0.4);
  const inner = ring(5, 0.18);
  const nodes = [
    ...outer.map((p, i) => ({ id: `o${String(i)}`, label: `o${String(i + 1)}`, pos: p })),
    ...inner.map((p, i) => ({ id: `i${String(i)}`, label: `i${String(i + 1)}`, pos: p })),
  ];
  const pairs: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    pairs.push([i, (i + 1) % 5]);
    pairs.push([i, i + 5]);
    pairs.push([5 + i, 5 + ((i + 2) % 5)]);
  }
  return undirected(nodes, pairs);
}

export const K5 = 'K5';
export const K33 = 'K3,3';
export const SUBDIVIDED = 'Subdivided K3,3';
export const CUBE = 'Cube';
export const PETERSEN = 'Petersen graph';

export const EXAMPLES: Record<string, GraphSpec> = {
  [K5]: k5(),
  [K33]: k33(false),
  [SUBDIVIDED]: k33(true),
  [CUBE]: cube(),
  [PETERSEN]: petersen(),
};

export const EXAMPLE_NAMES = [K5, K33, SUBDIVIDED, CUBE, PETERSEN];
