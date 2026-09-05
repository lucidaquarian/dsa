import type { InputField, InputSchema } from '@/engine/registry';
import type { GraphSpec } from '@/engine/reducers/graph';
import { generateGraphInput, graphSchema, type GraphInput, type GraphInputOptions } from './input';

export const COLOUR_KINDS = ['connected', 'bipartite', 'cycle', 'complete', 'grid', 'tree'];

export const MAX_COLOURS = 4;

/**
 * The styles that stand in for colours, in the order they are handed out. Chosen to be as far
 * apart as the palette allows — amber, purple, red, teal — because two colours that read as the
 * same colour make the page say nothing. `compare` (blue) is left free for the node being tried.
 */
export const COLOUR_STYLES = ['active', 'visited', 'swap', 'path'] as const;

export interface ColourInput extends GraphInput {
  colours: number;
}

const colourField: InputField = {
  kind: 'int',
  key: 'colours',
  label: 'Colours allowed',
  range: [1, MAX_COLOURS],
  default: 3,
};

const OPTS: GraphInputOptions = {
  kinds: COLOUR_KINDS as never,
  presets: ['crown-6'],
  size: { min: 4, max: 9, default: 7 },
};

export const greedyColourSchema: InputSchema = graphSchema(OPTS);

export const mColourSchema: InputSchema = {
  fields: [...graphSchema(OPTS).fields, colourField],
};

export function generateColourGraph(seed: number): GraphInput {
  return generateGraphInput(seed, OPTS);
}

/**
 * A colour budget that the graph can sometimes meet and sometimes cannot, so the page shows both
 * the search succeeding and the search exhausting every option.
 */
export function generateMColourInput(seed: number): ColourInput {
  const base = generateColourGraph(seed);
  return { ...base, colours: 2 + (seed % 2) };
}

/** Both ends of every edge, ignoring direction — a colouring is a question about adjacency. */
export function adjacencyOf(spec: GraphSpec): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const node of spec.nodes) out.set(node.id, []);
  for (const edge of spec.edges) {
    if (edge.from === edge.to) continue;
    out.get(edge.from)?.push(edge.to);
    out.get(edge.to)?.push(edge.from);
  }
  return out;
}

/** Whether no edge joins two nodes of the same colour — the definition of a proper colouring. */
export function isProperColouring(spec: GraphSpec, colour: Map<string, number>): boolean {
  for (const edge of spec.edges) {
    if (edge.from === edge.to) continue;
    const a = colour.get(edge.from);
    const b = colour.get(edge.to);
    if (a === undefined || b === undefined) return false;
    if (a === b) return false;
  }
  return true;
}

/** The largest number of neighbours any node has. Greedy never needs more than one colour past it. */
export function maxDegree(spec: GraphSpec): number {
  const adjacency = adjacencyOf(spec);
  return Math.max(0, ...[...adjacency.values()].map((list) => new Set(list).size));
}

/**
 * Every assignment of `m` colours tried in turn — the reference the backtracking page is checked
 * against. Exponential on purpose: it knows nothing about pruning, so it cannot share a bug.
 */
export function bruteForceColourable(spec: GraphSpec, m: number): boolean {
  const ids = spec.nodes.map((node) => node.id);
  if (m <= 0) return ids.length === 0;
  const colour = new Map<string, number>();
  const walk = (i: number): boolean => {
    if (i === ids.length) return isProperColouring(spec, colour);
    const id = ids[i];
    if (id === undefined) return false;
    for (let c = 0; c < m; c++) {
      colour.set(id, c);
      if (walk(i + 1)) return true;
    }
    colour.delete(id);
    return false;
  };
  return walk(0);
}
