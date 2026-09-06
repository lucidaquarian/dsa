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
 * One line per category, shown on the home page cards and under the sidebar heading, so a
 * collapsed section still says what is inside it. Typed against `Category` rather than `string`
 * so a new category cannot ship without one, which is how the home page came to have seven
 * blank cards. These name what the section shows rather than listing its pages: the page names
 * are one click away and the count is already beside the heading.
 */
export const CATEGORY_SUMMARIES: Readonly<Record<Category, string>> = {
  sorting: 'Bars that swap, merge, and settle into order.',
  searching: 'Narrowing down where a value can be.',
  array: 'Pointers and windows moving over a sequence.',
  'linked-list': 'Nodes, pointers, and the links between them.',
  'stack-queue': 'Last in first out, first in first out.',
  tree: 'Binary search trees and rotations.',
  heap: 'The array and the tree, side by side.',
  graph: 'Traversal, shortest paths, spanning trees.',
  backtracking: 'Choices made, and unmade when they fail.',
  greedy: 'The best step now, and when that is enough.',
  dp: 'Tables that remember every subproblem.',
  hashing: 'Buckets, probes, and load factors.',
  string: 'Pattern windows sliding over text.',
  maths: 'Primes, factors, and modular arithmetic.',
  bits: 'Working on the binary representation directly.',
  geometry: 'Points, hulls, and sweeps in the plane.',
  complexity: 'How cost is described, and why the description helps.',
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
}
export type InputField = IntArrayField | IntField | StringField | SelectField | GraphField;

export interface InputSchema {
  fields: InputField[];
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

export interface Registry {
  all: AlgorithmMeta[];
  byId(id: string): AlgorithmMeta | undefined;
  byCategory(): { category: Category; algorithms: AlgorithmMeta[] }[];
}

export function createRegistry(algorithms: AlgorithmMeta[]): Registry {
  const ids = new Set<string>();
  for (const a of algorithms) {
    if (ids.has(a.id)) throw new Error(`Duplicate algorithm id: ${a.id}`);
    ids.add(a.id);
  }
  const map = new Map(algorithms.map((a) => [a.id, a] as const));
  return {
    all: algorithms,
    byId: (id) => map.get(id),
    byCategory() {
      const groups = new Map<Category, AlgorithmMeta[]>();
      for (const a of algorithms) {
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
