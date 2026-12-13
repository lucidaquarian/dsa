import type { Trace, TracedKind } from './trace';

export type Category =
  | 'sorting'
  | 'searching'
  | 'array'
  | 'linked-list'
  | 'stack-queue'
  | 'tree'
  | 'heap'
  | 'graph'
  | 'backtracking'
  | 'greedy'
  | 'dp'
  | 'hashing'
  | 'string'
  | 'maths'
  | 'bits'
  | 'geometry'
  | 'complexity';

// The order here is the order the sidebar and the gallery show the categories in.
export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  sorting: 'Sorting',
  searching: 'Searching',
  array: 'Array techniques',
  'linked-list': 'Linked lists',
  'stack-queue': 'Stacks and queues',
  tree: 'Trees',
  heap: 'Heaps',
  graph: 'Graphs',
  backtracking: 'Recursion and backtracking',
  greedy: 'Greedy',
  dp: 'Dynamic programming',
  hashing: 'Hashing',
  string: 'Strings',
  maths: 'Mathematics',
  bits: 'Bit manipulation',
  geometry: 'Geometry',
  complexity: 'Complexity',
};

/**
 * One line per category, shown on the home page cards, at the top of a category page, and as
 * the description of the sidebar section. Typed against `Category` rather than `string` so a
 * new category cannot ship without one, which is how the home page came to have seven blank
 * cards. These name what the section shows rather than listing its pages: the page names are
 * one click away and the count is already beside the heading.
 *
 * A summary has to cover the whole category, not just the pages it opened with. Several of
 * these had fallen behind what was added later — `maths` said "primes, factors, and modular
 * arithmetic" while holding Karatsuba, Strassen and the FFT, and `tree` said "binary search
 * trees and rotations" while holding segment trees, Fenwick trees and B-trees. Widening a
 * category means revisiting the line here.
 */
export const CATEGORY_SUMMARIES: Readonly<Record<Category, string>> = {
  sorting: 'Bars that swap, merge, and settle into order.',
  searching: 'Narrowing down where a value can be.',
  array: 'Pointers, windows, prefix sums, and matrices.',
  'linked-list': 'Nodes, pointers, and the links between them.',
  'stack-queue': 'Last in first out, first in first out, and what builds on them.',
  tree: 'Search trees, balancing rotations, and range queries.',
  heap: 'Sift up, sift down, and the heaps built from them.',
  graph: 'Traversal, shortest paths, flow, and connectivity.',
  backtracking: 'Choices made, and unmade when they fail.',
  greedy: 'The best step now, and when that is enough.',
  dp: 'Tables that remember every subproblem.',
  hashing: 'Hash functions, buckets, probes, and filters.',
  string: 'Pattern matching, tries, and suffix structures.',
  maths: 'Primes, modular arithmetic, and fast multiplication.',
  bits: 'Working on the binary representation directly.',
  geometry: 'Points, hulls, and sweeps in the plane.',
  complexity: 'How cost is described, and why the description helps.',
};

/**
 * Three bar heights per category, drawn as the small glyph on its home page card. They carry no
 * data — seventeen identical white rectangles gave the eye nothing to travel down, and a shape
 * that differs per card does, whether or not you can read it. Typed against `Category` for the
 * same reason the summaries are: a new category cannot ship without one.
 */
export const CATEGORY_GLYPH: Readonly<Record<Category, [string, string, string]>> = {
  sorting: ['40%', '100%', '70%'],
  searching: ['100%', '55%', '30%'],
  array: ['60%', '60%', '60%'],
  'linked-list': ['35%', '70%', '100%'],
  'stack-queue': ['100%', '75%', '50%'],
  tree: ['50%', '100%', '50%'],
  heap: ['100%', '65%', '40%'],
  graph: ['70%', '100%', '85%'],
  backtracking: ['100%', '60%', '30%'],
  greedy: ['30%', '60%', '100%'],
  dp: ['45%', '75%', '100%'],
  hashing: ['80%', '40%', '80%'],
  string: ['60%', '100%', '60%'],
  maths: ['90%', '50%', '70%'],
  bits: ['100%', '30%', '100%'],
  geometry: ['55%', '85%', '40%'],
  complexity: ['30%', '60%', '100%'],
};

export type Lang = 'ts' | 'python' | 'java';

/** Displayed source per language. `ts` is required; `line` numbers refer to it. */
export type Source = { ts: string } & Partial<Record<Lang, string>>;

export interface IntArrayField {
  kind: 'intArray';
  key: string;
  label: string;
  size: { min: number; max: number; default: number };
  range: [number, number];
  sorted?: boolean;
  distinct?: boolean;
}
export interface IntField {
  kind: 'int';
  key: string;
  label: string;
  range: [number, number];
  default: number;
}
export interface StringField {
  kind: 'string';
  key: string;
  label: string;
  maxLength: number;
  default: string;
}
export interface SelectField {
  kind: 'select';
  key: string;
  label: string;
  options: string[];
  default: string;
}
export type GraphKindName =
  | 'connected'
  | 'dag'
  | 'bipartite'
  | 'grid'
  | 'complete'
  | 'cycle'
  | 'tree'
  | 'disconnected'
  | 'eulerian'
  | 'flow';
export interface GraphField {
  kind: 'graph';
  key: string;
  label: string;
  /** Generator kinds offered in the panel; presets are offered as `preset:<name>`. */
  kinds: GraphKindName[];
  presets?: string[];
  size: { min: number; max: number; default: number };
  directed?: boolean;
  weighted?: boolean;
  weightRange?: [number, number];
  /**
   * False when the page cannot take a pair of nodes joined in both directions.
   *
   * The residual network the flow pages share gives one number to each ordered pair, which is
   * exactly right for the max-flow question: with real arcs both ways that number is
   * cap(v,u) − f(v,u) + f(u,v), the residual capacity. It cannot carry a price, though.
   * Traversing B→A is either sending real flow at B→A's own cost or undoing flow on A→B at
   * minus A→B's cost, and `min-cost-max-flow` has one number to put either in — so it priced
   * an undo at the forward arc's cost and published a total cost of −5 on a two-node network
   * whose only maximum flow costs 4. The max-flow pages are unaffected and still accept such a
   * network.
   */
  antiparallel?: boolean;
}
export type InputField = IntArrayField | IntField | StringField | SelectField | GraphField;

export interface InputSchema {
  fields: InputField[];
  /**
   * One rule about the input as a whole, for what no single field can say.
   *
   * `segmented-sieve` is the case that needed it: a window start and a window end, each legal on
   * its own anywhere in its range, and every pair legal too except for the width between them.
   * Every step of that page holds a snapshot of every cell in the window, so the trace grows
   * with the square of the width — measured at 3.3GB for 4,000 numbers, and the 9,199 the two
   * fields allow ran an 8GB heap out after two minutes. A field cannot see its neighbour, so the
   * schema says it here. Returns the message to show, or null when the input keeps to the rule.
   */
  check?: (input: Record<string, unknown>) => string | null;
}

export interface Complexity {
  time: { best: string; average: string; worst: string };
  space: string;
}

export interface AlgorithmMeta<K extends TracedKind = TracedKind, I = unknown> {
  /** URL-safe id, for example `bubble-sort`. */
  id: string;
  name: string;
  category: Category;
  structure: K;
  complexity: Complexity;
  tags: string[];
  source: Source;
  inputSchema: InputSchema;
  generateInput(seed: number): I;
  run(input: I): Trace<K>;
  contentPath?: string;
}

/** Identity helper that pins the generics from the literal. */
export function defineAlgorithm<K extends TracedKind, I>(
  meta: AlgorithmMeta<K, I>,
): AlgorithmMeta<K, I> {
  return meta;
}

/** Splits displayed source into lines. Line `n` of the trace is `sourceLines(src)[n - 1]`. */
export function sourceLines(source: string): string[] {
  return source.replace(/\n$/, '').split('\n');
}

/**
 * What a page is, to everything that is not running it.
 *
 * The sidebar, the search, the topic grid, the category pages and the curriculum need a name, a
 * place and a shape — never `run`, `source` or `inputSchema`. Measured over the 299 pages, these
 * four fields are 3% of the text that `AlgorithmMeta` carries, so holding the catalogue to them is
 * what lets the other 97% arrive one page at a time.
 */
export interface CatalogueEntry {
  id: string;
  name: string;
  category: Category;
  structure: TracedKind;
}

/**
 * The same three accessors over either shape.
 *
 * Generic in the entry rather than in the whole registry, and never inferred from the literal array
 * a caller passes: inferring it unions the 299 literal types and TypeScript then rejects the
 * assignment. Both entry points below pin `T` themselves and share one builder.
 */
export interface Registry<T extends { id: string; category: Category } = AlgorithmMeta> {
  all: T[];
  byId(id: string): T | undefined;
  byCategory(): { category: Category; algorithms: T[] }[];
}

function build<T extends { id: string; category: Category }>(entries: T[]): Registry<T> {
  const ids = new Set<string>();
  for (const a of entries) {
    if (ids.has(a.id)) throw new Error(`Duplicate algorithm id: ${a.id}`);
    ids.add(a.id);
  }
  const map = new Map(entries.map((a) => [a.id, a] as const));
  return {
    all: entries,
    byId: (id) => map.get(id),
    byCategory() {
      const groups = new Map<Category, T[]>();
      for (const a of entries) {
        const list = groups.get(a.category) ?? [];
        list.push(a);
        groups.set(a.category, list);
      }
      return (Object.keys(CATEGORY_LABELS) as Category[])
        .filter((c) => groups.has(c))
        .map((category) => ({ category, algorithms: groups.get(category) ?? [] }));
    },
  };
}

/** Every page, with its implementation. The barrel, and so the tests, still use this. */
export function createRegistry(algorithms: AlgorithmMeta[]): Registry {
  return build<AlgorithmMeta>(algorithms);
}

/** Every page, with only what naming and placing one needs. What the app ships. */
export function createCatalogue(entries: readonly CatalogueEntry[]): Registry<CatalogueEntry> {
  return build<CatalogueEntry>([...entries]);
}
