import type { InputSchema } from '@/engine/registry';

/**
 * What each push is charged under the accounting method. Three is the smallest whole charge that
 * keeps the bank solvent under doubling: one for the write, and two set aside so that the pair of
 * pushes that fill the second half of a block have paid for copying the whole block.
 */
export const CHARGE = 3;

export type Growth = 'double' | 'add one';

export const GROWTHS: Growth[] = ['double', 'add one'];

export interface AmortizedInput {
  pushes: number;
  growth: string;
  capacity: number;
}

export const amortizedSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'pushes', label: 'Pushes', range: [4, 24], default: 16 },
    { kind: 'select', key: 'growth', label: 'When full', options: GROWTHS, default: 'double' },
    { kind: 'int', key: 'capacity', label: 'Starting room', range: [1, 4], default: 1 },
  ],
};

export function growthOf(input: { growth?: string }): Growth {
  return input.growth === 'add one' ? 'add one' : 'double';
}

/**
 * Doubling is the default because it is the one that works. "Add one" is offered so the page can
 * be made to fail on demand, which is the only way to see that the choice mattered.
 */
export function generateAmortizedInput(seed: number): AmortizedInput {
  return { pushes: 12 + (seed % 5), growth: 'double', capacity: 1 };
}

/**
 * The cost of each push, counted by a second implementation that does no tracing: one for the
 * write, plus one per element copied when the store had to be replaced.
 */
export function referenceCosts(pushes: number, growth: Growth, capacity: number): number[] {
  const costs: number[] = [];
  let cap = capacity;
  let length = 0;
  for (let i = 0; i < pushes; i++) {
    let cost = 1;
    if (length === cap) {
      cost += length;
      cap = growth === 'double' ? cap * 2 : cap + 1;
    }
    costs.push(cost);
    length++;
  }
  return costs;
}

/** How many finds the run makes. Four is enough to see the first one pay for the rest. */
export const QUERIES = 4;

export interface FindInput {
  n: number;
  compress: string;
}

export const findSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'n', label: 'Chain length', range: [4, 12], default: 8 },
    {
      kind: 'select',
      key: 'compress',
      label: 'Path compression',
      options: ['on', 'off'],
      default: 'on',
    },
  ],
};

export function compressOf(input: { compress?: string }): boolean {
  return input.compress !== 'off';
}

/**
 * Compression is the default because the page is about what it buys. "Off" is offered so the
 * same queries can be priced without it, which is the only way the saving means anything.
 */
export function generateFindInput(seed: number): FindInput {
  return { n: 6 + (seed % 5), compress: 'on' };
}

/**
 * The deepest element first, then the next few up. The order matters: the first find is the one
 * that pays, and putting it anywhere else would hide that.
 */
export function queryOrder(n: number): number[] {
  const stop = Math.max(1, n - QUERIES);
  const order: number[] = [];
  for (let x = n - 1; x >= stop; x--) order.push(x);
  return order;
}

/**
 * What the queries must cost, from the shape rather than from a second walk up the chain. In the
 * starting chain element x sits at depth x, so without compression a find on x costs exactly x
 * hops and the chain is unchanged. With compression the first find costs n − 1 and leaves every
 * element pointing at the root, so each later find costs exactly one.
 */
export function predictedHops(n: number, compress: boolean): number {
  const order = queryOrder(n);
  if (!compress) return order.reduce((sum, x) => sum + x, 0);
  return n - 1 + (order.length - 1);
}

/**
 * The chain laid out along an elliptical arc rather than a line. This matters more than it looks:
 * a straight staircase puts every element on one line, so after compression the edge from the
 * deepest element to the root runs straight through every element between them and the flattened
 * star is drawn as the chain it just stopped being. No line meets an ellipse in three points, so
 * on an arc every compressed edge is its own visible chord.
 */
export function chainSpec(n: number): {
  directed: boolean;
  weighted: boolean;
  nodes: { id: string; label: string; pos: { x: number; y: number } }[];
  edges: { from: string; to: string }[];
} {
  const SWEEP = (Math.PI * 4) / 3;
  return {
    directed: true,
    weighted: false,
    nodes: Array.from({ length: n }, (_, i) => {
      const angle = -Math.PI / 2 + (SWEEP * i) / Math.max(1, n - 1);
      return {
        id: `n${String(i)}`,
        label: String(i),
        pos: { x: 0.5 + 0.4 * Math.cos(angle), y: 0.47 + 0.4 * Math.sin(angle) },
      };
    }),
    // The chain is part of the starting state rather than something the run builds, so the very
    // first frame already shows the shape the page is about. Edges built from a spec are given
    // ids e0, e1, ... in order, so the edge above element i is `e${i - 1}`.
    edges: Array.from({ length: Math.max(0, n - 1) }, (_, i) => ({
      from: `n${String(i + 1)}`,
      to: `n${String(i)}`,
    })),
  };
}
