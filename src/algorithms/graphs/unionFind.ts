import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import type { GraphSpec } from '@/engine/reducers/graph';
import { GraphTracer } from '@/engine/tracer';

const source = `class DisjointSet {
  parent: number[]; rank: number[];
  constructor(n: number) { this.parent = [...Array(n).keys()]; this.rank = Array(n).fill(0); }
  find(x: number): number {
    if (this.parent[x] !== x) this.parent[x] = this.find(this.parent[x]);
    return this.parent[x];
  }
  union(a: number, b: number): boolean {
    let ra = this.find(a), rb = this.find(b);
    if (ra === rb) return false;
    if (this.rank[ra] < this.rank[rb]) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    if (this.rank[ra] === this.rank[rb]) this.rank[ra]++;
    return true;
  }
}
`;

export interface UnionFindInput {
  n: number;
  ops: string;
}

export interface UfOp {
  name: 'union' | 'find';
  a: number;
  b?: number;
}

export function parseUfOps(text: string, n: number): UfOp[] {
  const ops: UfOp[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const token = raw.trim();
    if (!token) continue;
    const parts = token.split(/\s+/);
    const name = (parts[0] ?? '').toLowerCase();
    const nums = parts.slice(1).map(Number);
    const valid = nums.every((v) => Number.isInteger(v) && v >= 0 && v < n);
    if (name === 'union' && nums.length === 2 && valid)
      ops.push({ name, a: nums[0] ?? 0, b: nums[1] ?? 0 });
    else if (name === 'find' && nums.length === 1 && valid) ops.push({ name, a: nums[0] ?? 0 });
    else
      throw new Error(
        `"${token}" is not valid. Use "union a b" or "find a" with elements 0 to ${n - 1}.`,
      );
  }
  if (ops.length === 0) throw new Error('Enter at least one operation.');
  return ops;
}

export function generateUfOps(seed: number, n: number, count = 8): string {
  const rng = createRng(seed);
  const ops: string[] = [];
  for (let i = 0; i < count; i++) {
    if (rng.next() < 0.7) ops.push(`union ${rng.int(0, n - 1)} ${rng.int(0, n - 1)}`);
    else ops.push(`find ${rng.int(0, n - 1)}`);
  }
  return ops.join(', ');
}

/** Elements laid out on a grid so only the parent links move. */
export function forestSpec(n: number): GraphSpec {
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  return {
    directed: true,
    weighted: false,
    nodes: Array.from({ length: n }, (_, i) => ({
      id: `n${i}`,
      label: String(i),
      pos: { x: ((i % cols) + 0.5) / cols, y: (Math.floor(i / cols) + 0.5) / rows },
    })),
    edges: [],
  };
}

export const unionFind = defineAlgorithm({
  id: 'union-find',
  name: 'Union-find (disjoint set)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(1)', average: 'O(α(n))', worst: 'O(log n)' }, space: 'O(n)' },
  tags: ['disjoint-set', 'union-by-rank', 'path-compression', 'forest'],
  source: { ts: source },
  inputSchema: {
    fields: [
      { kind: 'int', key: 'n', label: 'Elements', range: [2, 16], default: 8 },
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 200,
        default: 'union 0 1, union 2 3, union 1 3, find 2, union 4 5, union 3 5, find 4',
      },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    const n = rng.int(6, 10);
    return { n, ops: generateUfOps(seed, n) };
  },
  run(input: UnionFindInput) {
    // Clamped, not trusted: an input that omits the field is legal (see engine/validate.ts),
    // and `Array.from({ length: NaN })` is empty while the drawn forest is not.
    const n = clampInt(input.n, 2, 16, 8);
    const ops = parseUfOps(input.ops, n);
    const t = GraphTracer.fromSpec(forestSpec(n));
    const parent = Array.from({ length: n }, (_, i) => i);
    const rank = Array.from({ length: n }, () => 0);
    const id = (i: number) => `n${i}`;
    const edgeId = (child: number) => `p${child}`;
    const setParent = (child: number, p: number, line: number, say: string) => {
      const old = parent[child];
      parent[child] = p;
      if (old !== undefined && old !== child) t.removeEdge(edgeId(child));
      if (p !== child) t.line(line).say(say).addEdge(edgeId(child), id(child), id(p));
      else t.line(line).say(say).note('root');
    };
    t.line(3).say(`${n} elements, each its own root with rank 0.`).note('init');
    for (let i = 0; i < n; i++) t.setNodeMeta(id(i), 'r', 0);

    const find = (x: number): number => {
      t.line(4).say(`find(${x}).`).pointer('x', id(x));
      const p = parent[x] ?? x;
      if (p !== x) {
        t.line(5)
          .say(`${x} is not a root; follow its parent ${p}.`)
          .highlightEdge([edgeId(x)], 'compare');
        const root = find(p);
        if (root !== p)
          setParent(x, root, 5, `Path compression: point ${x} straight at the root ${root}.`);
        t.pointer('x', id(x));
        t.line(6).say(`find(${x}) = ${root}.`).highlightEdge([], 'compare');
        return root;
      }
      t.line(6)
        .say(`${x} is a root: find(${x}) = ${x}.`)
        .highlightNode([id(x)], 'found');
      return x;
    };

    for (const op of ops) {
      if (op.name === 'find') {
        const r = find(op.a);
        t.auxiliary('result', 'map', { op: `find ${op.a}`, root: r });
        t.highlightNode([], 'found');
        continue;
      }
      const b = op.b ?? 0;
      t.line(8).say(`union(${op.a}, ${b}).`).note('union');
      let ra = find(op.a);
      let rb = find(b);
      t.highlightNode([], 'found');
      t.line(9)
        .say(`Roots: ${ra} and ${rb}.`)
        .highlightNode([id(ra), id(rb)], 'active');
      if (ra === rb) {
        t.line(10)
          .say(`Same root: ${op.a} and ${b} are already in one set. Nothing to do.`)
          .highlightNode([], 'active');
        t.auxiliary('result', 'map', { op: `union ${op.a} ${b}`, merged: false });
        continue;
      }
      if ((rank[ra] ?? 0) < (rank[rb] ?? 0)) {
        [ra, rb] = [rb, ra];
        t.line(11)
          .say(
            `Union by rank: attach the shorter tree (${rb}, rank ${rank[rb]}) under the taller (${ra}, rank ${rank[ra]}).`,
          )
          .note('swap');
      }
      setParent(rb, ra, 12, `Point root ${rb} at root ${ra}.`);
      if (rank[ra] === rank[rb]) {
        rank[ra] = (rank[ra] ?? 0) + 1;
        t.line(13)
          .say(`Equal ranks, so ${ra}'s rank grows to ${rank[ra]}.`)
          .setNodeMeta(id(ra), 'r', rank[ra] ?? 0);
      }
      t.highlightNode([], 'active');
      t.pointer('x', null);
      t.line(14)
        .say(
          `Merged. ${
            new Set(
              parent.map((_, i) => {
                let r = i;
                while (parent[r] !== r) r = parent[r] ?? r;
                return r;
              }),
            ).size
          } sets remain.`,
        )
        .auxiliary('result', 'map', { op: `union ${op.a} ${b}`, merged: true });
    }
    t.pointer('x', null);
    const roots = parent.filter((p, i) => p === i);
    t.line(1)
      .say(
        `Done: ${roots.length} set${roots.length === 1 ? '' : 's'} with roots ${roots.join(', ')}.`,
      )
      .highlightNode(roots.map(id), 'found');
    return t.finish();
  },
});
