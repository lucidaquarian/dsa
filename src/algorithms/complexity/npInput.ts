import type { InputSchema } from '@/engine/registry';

export interface Problem {
  id: string;
  /** At most four characters: a graph node is 16px across and fits about that many. */
  label: string;
  name: string;
  pos: { x: number; y: number };
  /** True for the two easy cousins: no reduction drawn here runs into them. */
  easy?: boolean;
}

/**
 * Laid out in bands by how far each problem sits from SAT along Karp's reductions, with the two
 * problems that are in P on a band of their own at the bottom. They have no arrow into them and
 * that absence is the point, so they must not sit directly under a cousin, where a reader would
 * read the gap as an edge.
 */
export const PROBLEMS: Problem[] = [
  { id: 'sat', label: 'SAT', name: 'Boolean satisfiability', pos: { x: 0.42, y: 0.09 } },
  { id: '3sat', label: '3SAT', name: '3-satisfiability', pos: { x: 0.42, y: 0.29 } },
  { id: 'clique', label: 'CLIQ', name: 'clique', pos: { x: 0.1, y: 0.5 } },
  { id: 'ham', label: 'HAM', name: 'Hamiltonian cycle', pos: { x: 0.32, y: 0.5 } },
  { id: '3col', label: '3COL', name: '3-colouring', pos: { x: 0.58, y: 0.5 } },
  { id: 'subset', label: 'SUM', name: 'subset sum', pos: { x: 0.85, y: 0.5 } },
  { id: 'is', label: 'IS', name: 'independent set', pos: { x: 0.1, y: 0.7 } },
  { id: 'tsp', label: 'TSP', name: 'the travelling salesman', pos: { x: 0.32, y: 0.7 } },
  { id: 'part', label: 'PART', name: 'partition', pos: { x: 0.85, y: 0.7 } },
  { id: '2sat', label: '2SAT', name: '2-satisfiability', pos: { x: 0.3, y: 0.92 }, easy: true },
  { id: '2col', label: '2COL', name: '2-colouring', pos: { x: 0.62, y: 0.92 }, easy: true },
];

export interface Reduction {
  from: string;
  to: string;
  /** One sentence: what the map does, not how it is proved. */
  gadget: string;
}

/** Named so the focus lookup has a total fallback without an assertion. */
const SAT_TO_CLIQUE: Reduction = {
  from: '3sat',
  to: 'clique',
  gadget: 'each clause becomes a triangle of literals, and edges join literals that agree',
};

/** Karp's chain, in the order the page walks it: breadth first from SAT. */
export const REDUCTIONS: Reduction[] = [
  {
    from: 'sat',
    to: '3sat',
    gadget: 'a long clause is split into a chain of three-literal clauses joined by new variables',
  },
  SAT_TO_CLIQUE,
  {
    from: '3sat',
    to: 'ham',
    gadget: 'each variable becomes a two-way track, and each clause a node the tour must visit',
  },
  {
    from: '3sat',
    to: '3col',
    gadget: 'true, false and a spare colour, with a gadget per clause that refuses all-false',
  },
  {
    from: '3sat',
    to: 'subset',
    gadget: 'each literal becomes a decimal number with a one in its variable and clause columns',
  },
  {
    from: 'clique',
    to: 'is',
    gadget: 'take the complement graph: a clique there is an independent set here',
  },
  {
    from: 'ham',
    to: 'tsp',
    gadget: 'give existing roads length one and every missing road length two',
  },
  {
    from: 'subset',
    to: 'part',
    gadget: 'add two numbers that shift the target to exactly half the new total',
  },
];

export interface NpInput {
  focus: string;
}

export const FOCUSES = ['3SAT to clique', '3SAT to subset sum', 'Hamiltonian cycle to TSP'];

const FOCUS_EDGE: Record<string, string> = {
  '3SAT to clique': '3sat>clique',
  '3SAT to subset sum': '3sat>subset',
  'Hamiltonian cycle to TSP': 'ham>tsp',
};

export const npSchema: InputSchema = {
  fields: [
    {
      kind: 'select',
      key: 'focus',
      label: 'Reduction to look at',
      options: FOCUSES,
      default: '3SAT to clique',
    },
  ],
};

export function focusOf(input: { focus?: string }): Reduction {
  const key = FOCUS_EDGE[input.focus ?? ''] ?? '3sat>clique';
  const [from, to] = key.split('>');
  return REDUCTIONS.find((r) => r.from === from && r.to === to) ?? SAT_TO_CLIQUE;
}

export function generateNpInput(seed: number): NpInput {
  return { focus: FOCUSES[seed % FOCUSES.length] ?? FOCUSES[0] ?? '3SAT to clique' };
}

/**
 * Everything SAT reaches, worked out by walking the reduction edges rather than listed. The two
 * easy problems are absent from the answer, and a test checks that they stay absent.
 */
export function reachableFromSat(): string[] {
  const seen = new Set<string>(['sat']);
  const order: string[] = ['sat'];
  for (;;) {
    const next = REDUCTIONS.find((r) => seen.has(r.from) && !seen.has(r.to));
    if (!next) return order;
    seen.add(next.to);
    order.push(next.to);
  }
}
