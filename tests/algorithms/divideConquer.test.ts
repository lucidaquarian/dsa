import { describe, expect, it } from 'vitest';
import { countInversions } from '@/algorithms/sorting/countInversions';
import { karatsuba } from '@/algorithms/recursion/karatsuba';
import { nQueens } from '@/algorithms/recursion/nQueens';
import { strassen } from '@/algorithms/recursion/strassen';
import { describeSnapshot } from '@/engine/describe';
import type { Category, Complexity, InputSchema, Source } from '@/engine/registry';
import type {
  CompositeSnapshot,
  GraphSnapshot,
  GridSnapshot,
  Trace,
  TracedKind,
} from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

const lastOf = <K extends TracedKind>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const auxOf = (state: unknown): Record<string, unknown> => (state ?? {}) as Record<string, unknown>;

const num = (value: unknown): number => Number(value);

function panel(snapshot: CompositeSnapshot, name: string): unknown {
  const found = snapshot.panels.find((p) => p.name === name);
  if (!found) throw new Error(`no panel ${name}`);
  return found.state;
}

/**
 * The invariants the registry-wide tests apply to every page. They cannot reach these four until
 * the pages are registered, so they are replicated here rather than left until then.
 */
const PLURALS = [
  'additions',
  'calls',
  'cells',
  'columns',
  'digits',
  'digit products',
  'inversions',
  'multiplications',
  'nodes',
  'pairs',
  'products',
  'queens',
  'steps',
  'values',
];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

interface Page<I> {
  id: string;
  name: string;
  category: Category;
  structure: TracedKind;
  complexity: Complexity;
  tags: string[];
  source: Source;
  inputSchema: InputSchema;
  generateInput(seed: number): I;
  run(input: I): Trace;
}

function describeSharedInvariants(meta: Page<never>): void {
  describe(`${meta.name}: catalogue invariants`, () => {
    it('describes its initial and final snapshot, and says something different at the end', () => {
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed));
        const last = lastOf(trace);
        const first = describeSnapshot(trace.structure, trace.initial);
        const end = describeSnapshot(trace.structure, last);
        for (const text of [first, end]) {
          expect(text.length, meta.id).toBeGreaterThan(0);
          expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
          expect(text, meta.id).not.toContain('undefined');
          expect(text, meta.id).not.toContain('NaN');
        }
        expect(end, `${meta.id} seed ${seed}`).not.toBe(first);
      }
    });

    it('never narrates a count of one with a plural noun, and always ends its sentences', () => {
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed));
        for (const event of trace.events) {
          const message: string | undefined = event.message;
          if (message === undefined) continue;
          expect(singularPlural.test(message), `${meta.id} seed ${seed}: ${message}`).toBe(false);
          expect(message.endsWith('.'), `${meta.id}: ${message}`).toBe(true);
          expect(message, meta.id).not.toContain('undefined');
          expect(message, meta.id).not.toContain('NaN');
        }
      }
    });

    it('is deterministic and refers only to real, executable source lines', () => {
      for (const seed of [1, 2, 3]) {
        const input = meta.generateInput(seed);
        const a = meta.run(input);
        expect(JSON.stringify(a.events)).toBe(JSON.stringify(meta.run(input).events));
        expectValidLineReferences(meta, a);
      }
    });
  });
}

// ---------------------------------------------------------------- count inversions

/** Every pair, checked directly against the definition. Slow, and obviously right. */
function inversionsByDefinition(values: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      if ((values[i] ?? 0) > (values[j] ?? 0)) total++;
    }
  }
  return total;
}

const inversionResult = (values: number[]): Record<string, unknown> =>
  auxOf(lastOf(countInversions.run({ values })).auxiliary.result?.state);

describe('Count inversions', () => {
  it('agrees with the double loop on seeded inputs', () => {
    for (const seed of SEEDS) {
      const input = countInversions.generateInput(seed);
      expect(
        num(inversionResult(input.values).inversions),
        `seed ${seed}: ${input.values.join(',')}`,
      ).toBe(inversionsByDefinition(input.values));
    }
  });

  it('agrees with the double loop on sorted, reversed, equal and short inputs', () => {
    const cases: number[][] = [
      [1, 2, 3, 4, 5, 6, 7, 8],
      [8, 7, 6, 5, 4, 3, 2, 1],
      [4, 4, 4, 4, 4, 4],
      [2, 1],
      [5],
      [3, 1, 2, 3, 1, 2, 9, 9, 0],
    ];
    for (const values of cases) {
      expect(num(inversionResult(values).inversions), values.join(',')).toBe(
        inversionsByDefinition(values),
      );
    }
  });

  it('finds exactly n(n-1)/2 inversions in a reversed list', () => {
    for (let n = 2; n <= 12; n++) {
      const values = Array.from({ length: n }, (_, i) => n - i);
      expect(num(inversionResult(values).inversions), `n = ${n}`).toBe((n * (n - 1)) / 2);
    }
  });

  it('leaves the values sorted, as a permutation of the input', () => {
    for (const seed of SEEDS) {
      const input = countInversions.generateInput(seed);
      const last = lastOf(countInversions.run(input));
      const values = last.elements.map((e) => e.value);
      expect(values, `seed ${seed}`).toEqual([...input.values].sort((a, b) => a - b));
      expect(last.sorted.length).toBe(input.values.length);
    }
  });

  /**
   * The page's claim is that one merge step settles a whole block of pairs at once. Counting one
   * pair per step instead of `mid - i + 1` still sorts, and still counts correctly whenever every
   * block happens to be a single value — so this is the assertion that separates the two.
   */
  it('settles more pairs than it takes steps to settle them', () => {
    let strictlyFewerSteps = 0;
    for (const seed of SEEDS) {
      const input = countInversions.generateInput(seed);
      const result = inversionResult(input.values);
      const inversions = num(result.inversions);
      const steps = num(result['counting steps']);
      expect(steps, `seed ${seed}`).toBeLessThanOrEqual(inversions);
      if (steps < inversions) strictlyFewerSteps++;
    }
    expect(strictlyFewerSteps).toBe(SEEDS.length);
    // And a reversed list of ten values holds 45 pairs; no merge can take 45 steps to find them.
    const reversed = Array.from({ length: 10 }, (_, i) => 10 - i);
    expect(num(inversionResult(reversed)['counting steps'])).toBeLessThan(45);
  });

  it('narrates a block being jumped, not a number appearing', () => {
    const trace = countInversions.run({ values: [5, 6, 7, 8, 1, 2, 3, 4] });
    const jumps = trace.events.filter((e) => /settles \d+ pairs at once/.test(e.message ?? ''));
    expect(jumps.length).toBeGreaterThan(0);
    // Every left value still waiting is shown, so the count is visibly a block on the canvas.
    const highlighted = trace.snapshots.some((s) =>
      s.highlights.some((h) => h.style === 'path' && h.indices.length > 1),
    );
    expect(highlighted).toBe(true);
  });
});

describeSharedInvariants(countInversions as unknown as Page<never>);

// ---------------------------------------------------------------- n-queens

/** Every arrangement of one queen per row, filtered by the definition of an attack. */
function allSolutions(n: number): number[][] {
  const found: number[][] = [];
  const cols: number[] = [];
  const walk = (row: number): void => {
    if (row === n) {
      found.push([...cols]);
      return;
    }
    for (let col = 0; col < n; col++) {
      cols.push(col);
      walk(row + 1);
      cols.pop();
    }
  };
  walk(0);
  return found.filter((arrangement) =>
    arrangement.every((c, r) =>
      arrangement.every(
        (other, s) => r === s || (other !== c && Math.abs(other - c) !== Math.abs(s - r)),
      ),
    ),
  );
}

const queensResult = (n: number): Record<string, unknown> =>
  auxOf(lastOf(nQueens.run({ n })).auxiliary.result?.state);

/**
 * The three directions a queen attacks in: the words the opening narration has to name each one
 * by, and the constraint each one puts on a finished board. They sit in one table so that the
 * rule the page states and the rule its own output is held to cannot drift apart. `placed[r]` is
 * every column holding a queen in row r, read off the final board.
 */
const ATTACK_DIRECTIONS: readonly {
  readonly direction: string;
  readonly named: RegExp;
  readonly holds: (placed: readonly number[][]) => boolean;
  /** A board that breaks this direction and no other, so the three cannot collapse into one. */
  readonly breaks: readonly number[][];
}[] = [
  // The row is the direction `solve` never evaluates: it indexes by row, so a same-row pair is
  // unconstructible and no value in the trace tells a rule that names the row from one that drops
  // it. The board it finishes on is the only place the row constraint shows, so that is where it
  // is checked — the page may not state the rule with this direction missing.
  {
    direction: 'row',
    named: /attack each other[^.]*\ba row\b/,
    holds: (placed) => placed.every((row) => row.length === 1),
    breaks: [[1, 3], [], [0], [2]],
  },
  {
    direction: 'column',
    named: /attack each other[^.]*\ba column\b/,
    holds: (placed) => new Set(placed.flat()).size === placed.flat().length,
    breaks: [[0], [2], [0], [2]],
  },
  {
    direction: 'diagonal',
    named: /attack each other[^.]*\ba diagonal\b/,
    holds: (placed) =>
      placed.every((here, r) =>
        placed.every(
          (there, s) =>
            r === s || here.every((a) => there.every((b) => Math.abs(a - b) !== Math.abs(s - r))),
        ),
      ),
    breaks: [[0], [1], [3], [2]],
  },
];

/** Every column holding a queen, row by row, read off the board panel of a finished run. */
function queensByRow(snapshot: CompositeSnapshot): number[][] {
  const board = panel(snapshot, 'board') as GridSnapshot;
  return Array.from({ length: board.rows }, (_, r) =>
    (board.cells[r] ?? []).map((cell, c) => (cell === 'Q' ? c : -1)).filter((c) => c >= 0),
  );
}

/** The rule is stated unconditionally before the search starts, so it is event 0 of every run. */
const queensOpening = (seed: number): string =>
  nQueens.run(nQueens.generateInput(seed)).events[0]?.message ?? '';

describe('N-queens', () => {
  it('has the solution counts the problem is known for', () => {
    // Checks the reference itself before anything is checked against it.
    expect(allSolutions(4).length).toBe(2);
    expect(allSolutions(5).length).toBe(10);
    expect(allSolutions(6).length).toBe(4);
    expect(allSolutions(7).length).toBe(40);
    expect(allSolutions(3).length).toBe(0);
  });

  it('finds the first solution in column order, for every board it offers', () => {
    for (let n = 4; n <= 7; n++) {
      const expected = allSolutions(n)[0];
      if (!expected) throw new Error(`no solution for ${n}`);
      const result = queensResult(n);
      expect(result.solved, `n = ${n}`).toBe(true);
      expect(String(result.columns), `n = ${n}`).toBe(expected.join(','));
    }
  });

  it('proves that three queens cannot be placed at all', () => {
    const result = queensResult(3);
    expect(result.solved).toBe(false);
    expect(num(result.placed)).toBe(num(result['taken back']));
  });

  it('leaves a board holding one queen per row, none attacking another', () => {
    for (const seed of SEEDS) {
      const input = nQueens.generateInput(seed);
      const snapshot = lastOf(nQueens.run(input));
      const board = panel(snapshot, 'board') as GridSnapshot;
      const placed: number[] = [];
      for (let r = 0; r < board.rows; r++) {
        const row = board.cells[r] ?? [];
        const queens = row.map((cell, c) => (cell === 'Q' ? c : -1)).filter((c) => c >= 0);
        expect(queens.length, `seed ${seed} row ${r}`).toBe(1);
        placed.push(queens[0] ?? -1);
      }
      expect(placed.length).toBe(input.n);
      for (let r = 0; r < placed.length; r++) {
        for (let s = r + 1; s < placed.length; s++) {
          const a = placed[r] ?? -1;
          const b = placed[s] ?? -1;
          expect(a, `seed ${seed}: same column`).not.toBe(b);
          expect(Math.abs(a - b), `seed ${seed}: same diagonal`).not.toBe(s - r);
        }
      }
    }
  });

  it('has three independent attack directions, the row among them', () => {
    // Checks the three constraints themselves before the page is checked against any of them: a
    // predicate that is always true pins nothing. Each board here breaks one direction and is
    // legal under the other two, so the row really does forbid arrangements that a rule reading
    // only "column or diagonal" would allow — which is why the sentence has to name it.
    for (const { direction, holds, breaks } of ATTACK_DIRECTIONS) {
      expect(holds(breaks), `${direction} accepts a board that breaks it`).toBe(false);
      for (const other of ATTACK_DIRECTIONS) {
        if (other.direction === direction) continue;
        expect(other.holds(breaks), `${other.direction} also rejects the ${direction} board`).toBe(
          true,
        );
      }
    }
  });

  it('names every direction a queen attacks in, and holds its own board to each of them', () => {
    const opening = queensOpening(1);
    expect(opening, `${nQueens.id}: the opening does not state the attack rule`).toContain(
      'Two queens attack each other',
    );
    for (const { direction, named, holds } of ATTACK_DIRECTIONS) {
      expect(
        named.test(opening),
        `${nQueens.id}: the rule omits the ${direction}: ${opening}`,
      ).toBe(true);
      for (const seed of SEEDS) {
        const placed = queensByRow(lastOf(nQueens.run(nQueens.generateInput(seed))));
        expect(holds(placed), `${nQueens.id} seed ${seed}: two queens share a ${direction}`).toBe(
          true,
        );
      }
    }
  });

  it('does not state the attack rule with the row direction dropped', () => {
    // A queen attacks along her rank as well as her file, and the conclusion drawn in the same
    // breath — that no row holds more than one — rests on exactly that direction, so a rule
    // reading "down a column or along a diagonal" would contradict the clause after it.
    expect(queensOpening(1), nQueens.id).not.toMatch(/down a column or along a diagonal/);
  });

  it('draws the search tree beside the board: a node per queen placed, all of them positioned', () => {
    for (const n of [4, 6, 7]) {
      const snapshot = lastOf(nQueens.run({ n }));
      const tree = panel(snapshot, 'tree') as GraphSnapshot;
      const placed = num(queensResult(n).placed);
      expect(Object.keys(tree.nodes).length, `n = ${n}`).toBe(placed + 1);
      expect(Object.keys(tree.edges).length, `n = ${n}`).toBe(placed);
      // Without a position on every node the renderer falls back to a force layout, and a
      // search tree drawn as a ball of string is worse than no tree at all.
      for (const node of Object.values(tree.nodes)) {
        expect(node.pos, `n = ${n}, node ${node.id}`).not.toBeNull();
        expect(node.pos?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect(node.pos?.x ?? -1).toBeLessThanOrEqual(1);
        expect(node.pos?.y ?? -1).toBeGreaterThanOrEqual(0);
        expect(node.pos?.y ?? -1).toBeLessThanOrEqual(1);
      }
      // Every node abandoned by the search stays drawn, marked as explored.
      expect(tree.visited.length).toBe(num(queensResult(n)['taken back']));
    }
  });

  it('backs out of a wrong queen on the boards it generates', () => {
    for (const seed of SEEDS) {
      const input = nQueens.generateInput(seed);
      expect(num(queensResult(input.n)['taken back']), `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('labels rows and columns short enough for the renderer to draw them', () => {
    const snapshot = lastOf(nQueens.run({ n: 7 }));
    const board = panel(snapshot, 'board') as GridSnapshot;
    for (const label of [...(board.rowLabels ?? []), ...(board.colLabels ?? [])]) {
      expect(label.length, label).toBeLessThanOrEqual(4);
    }
  });
});

describeSharedInvariants(nQueens as unknown as Page<never>);

// ---------------------------------------------------------------- Karatsuba

const karatsubaResult = (a: number, b: number): Record<string, unknown> =>
  auxOf(lastOf(karatsuba.run({ a, b })).auxiliary.products?.state);

describe('Karatsuba multiplication', () => {
  it('multiplies correctly', () => {
    for (const seed of SEEDS) {
      const input = karatsuba.generateInput(seed);
      expect(num(karatsubaResult(input.a, input.b).answer), `seed ${seed}`).toBe(input.a * input.b);
    }
    for (const [a, b] of [
      [10, 10],
      [99, 99],
      [47, 83],
      [1000, 9999],
      [1234, 5678],
      [100, 25],
      [9999, 9999],
    ] as [number, number][]) {
      expect(num(karatsubaResult(a, b).answer), `${a} x ${b}`).toBe(a * b);
    }
  });

  /**
   * The whole content of the page. Four half-size products would also give the right answer, so
   * a correctness test alone says nothing: the count is what has to be pinned.
   */
  it('uses three digit products where long multiplication uses four', () => {
    for (const [a, b] of [
      [47, 83],
      [10, 10],
      [99, 99],
    ] as [number, number][]) {
      const result = karatsubaResult(a, b);
      expect(num(result['digit products']), `${a} x ${b}`).toBe(3);
      expect(num(result['long multiplication']), `${a} x ${b}`).toBe(4);
    }
  });

  it('uses nine digit products on four-digit factors, where long multiplication uses sixteen', () => {
    for (const seed of SEEDS) {
      const input = karatsuba.generateInput(seed);
      const result = karatsubaResult(input.a, input.b);
      expect(num(result['digit products']), `seed ${seed}`).toBe(9);
      expect(num(result['long multiplication']), `seed ${seed}`).toBe(16);
    }
  });

  it('splits every sub-problem three ways and never four', () => {
    for (const [a, b] of [
      [47, 83],
      [1234, 5678],
    ] as [number, number][]) {
      const snapshot = lastOf(karatsuba.run({ a, b }));
      const children = new Map<string, number>();
      for (const edge of Object.values(snapshot.edges)) {
        children.set(edge.from, (children.get(edge.from) ?? 0) + 1);
      }
      expect(children.size, `${a} x ${b}`).toBeGreaterThan(0);
      for (const [id, count] of children) expect(count, `node ${id}`).toBe(3);
      // A perfect ternary tree: leaves are the multiplications actually done.
      const leaves = Object.keys(snapshot.nodes).filter((id) => !children.has(id));
      expect(leaves.length).toBe(num(karatsubaResult(a, b)['digit products']));
    }
  });
});

describeSharedInvariants(karatsuba as unknown as Page<never>);

// ---------------------------------------------------------------- Strassen

/** The definition: each entry is a row of A against a column of B. */
function multiply(v: readonly number[]): number[] {
  const a = v[0] ?? 0;
  const b = v[1] ?? 0;
  const c = v[2] ?? 0;
  const d = v[3] ?? 0;
  const e = v[4] ?? 0;
  const f = v[5] ?? 0;
  const g = v[6] ?? 0;
  const h = v[7] ?? 0;
  return [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h];
}

describe('Strassen matrix multiplication', () => {
  it('computes the same product as the definition', () => {
    const cases = SEEDS.map((seed) => strassen.generateInput(seed).values);
    cases.push([1, 1, 1, 1, 1, 1, 1, 1], [9, 9, 9, 9, 1, 2, 3, 4], [1, 2, 3, 4, 5, 6, 7, 8]);
    for (const values of cases) {
      const snapshot = lastOf(strassen.run({ values }));
      const c = panel(snapshot, 'c') as GridSnapshot;
      const got = [c.cells[0]?.[0], c.cells[0]?.[1], c.cells[1]?.[0], c.cells[1]?.[1]];
      expect(got, values.join(',')).toEqual(multiply(values));
    }
  });

  it('does seven multiplications where the obvious method does eight', () => {
    for (const seed of SEEDS) {
      const trace = strassen.run(strassen.generateInput(seed));
      const snapshot = lastOf(trace);
      const result = auxOf(snapshot.auxiliary.result?.state);
      expect(num(result.multiplications), `seed ${seed}`).toBe(7);
      expect(num(result['obvious method']), `seed ${seed}`).toBe(8);
      // And the table really holds seven products, each with both of its factors written out.
      const m = panel(snapshot, 'm') as GridSnapshot;
      expect(m.rows).toBe(7);
      for (let r = 0; r < m.rows; r++) {
        for (let c = 0; c < 3; c++) expect(m.cells[r]?.[c], `M${r + 1} column ${c}`).not.toBeNull();
      }
    }
  });

  it('shows the seven Strassen products, and builds the answer out of those', () => {
    // The published formulas, written here from the definition rather than read off the page.
    for (const seed of SEEDS) {
      const values = strassen.generateInput(seed).values;
      const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0] = values;
      const wanted = [
        (a + d) * (e + h),
        (c + d) * e,
        a * (f - h),
        d * (g - e),
        (a + b) * h,
        (c - a) * (e + f),
        (b - d) * (g + h),
      ];
      const snapshot = lastOf(strassen.run({ values }));
      const m = panel(snapshot, 'm') as GridSnapshot;
      const shown = wanted.map((_, i) => Number(m.cells[i]?.[2]));
      expect(shown, values.join(',')).toEqual(wanted);
      const [m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0] = shown;
      const cPanel = panel(snapshot, 'c') as GridSnapshot;
      expect([
        cPanel.cells[0]?.[0],
        cPanel.cells[0]?.[1],
        cPanel.cells[1]?.[0],
        cPanel.cells[1]?.[1],
      ]).toEqual([m1 + m4 - m5 + m7, m3 + m5, m2 + m4, m1 - m2 + m3 + m6]);
    }
  });

  it('reads out the eight products the obvious method needs, before doing seven', () => {
    const trace = strassen.run({ values: [1, 2, 3, 4, 5, 6, 7, 8] });
    const preamble = trace.events.find((e) => (e.message ?? '').includes('ae = '));
    expect(preamble?.message).toContain('ae = 5');
    expect(preamble?.message).toContain('dh = 32');
  });

  it('multiplies only combinations, never a bare pair of entries', () => {
    // Seven products of single entries would be eight minus one, not Strassen: at least one
    // factor of every product has to be a sum or a difference.
    const snapshot = lastOf(strassen.run(strassen.generateInput(1)));
    const m = panel(snapshot, 'm') as GridSnapshot;
    let combined = 0;
    for (let r = 0; r < m.rows; r++) {
      const l = String(m.cells[r]?.[0] ?? '');
      const right = String(m.cells[r]?.[1] ?? '');
      if (/[+-]/.test(l) || /[+-]/.test(right)) combined++;
    }
    expect(combined).toBe(7);
  });

  it("describes each product's factors as the table beside it writes them", () => {
    // Four of the seven multiply a combination by a plain entry (M2 = (c+d)·e, M3 = a·(f−h),
    // M4 = d·(g−e), M5 = (a+b)·h), so a sentence claiming both factors are combinations is
    // false on those four and contradicts the two factor cells the same step writes.
    const trace = strassen.run({ values: [1, 2, 3, 4, 5, 6, 7, 8] });
    const said = trace.events.map((e) => e.message ?? '').filter((m) => /^M\d = /.test(m));
    expect(said).toHaveLength(7);
    const factorsOf = (i: number): [string, string] => {
      const message = said[i] ?? '';
      const read = /^M\d = \((.+?)\) \u00d7 \((.+?)\) =/.exec(message);
      if (!read) throw new Error(`M${i + 1} does not read out its factors: ${message}`);
      return [read[1] ?? '', read[2] ?? ''];
    };
    const combination = (text: string): boolean => /[+-]/.test(text);

    // The four with a bare entry: the sentence names that entry and never claims otherwise.
    for (const [i, bare] of [
      [1, 'e'],
      [2, 'a'],
      [3, 'd'],
      [4, 'h'],
    ] as const) {
      const [l, r] = factorsOf(i);
      expect([l, r], `M${i + 1}`).toContain(bare);
      expect(combination(l) && combination(r), `M${i + 1}`).toBe(false);
      expect(said[i], `M${i + 1}`).not.toMatch(/both (factors )?are combinations/i);
      expect(said[i], `M${i + 1}`).toContain(`the single entry ${bare},`);
    }

    // The three that really do multiply two combinations say so.
    for (const i of [0, 5, 6]) {
      const [l, r] = factorsOf(i);
      expect(combination(l) && combination(r), `M${i + 1}`).toBe(true);
      expect(said[i], `M${i + 1}`).toContain('Both factors are combinations of entries.');
    }

    // The one claim all seven can carry: none of them is a plain pairing of two entries.
    for (const message of said) expect(message).toContain('None of the seven pairs one entry of A');
  });

  it('keeps every cell short enough for the renderer to draw it', () => {
    const snapshot = lastOf(strassen.run(strassen.generateInput(2)));
    for (const p of snapshot.panels) {
      const grid = p.state as GridSnapshot;
      for (const label of [...(grid.rowLabels ?? []), ...(grid.colLabels ?? [])]) {
        expect(label.length, `${p.name}: ${label}`).toBeLessThanOrEqual(5);
      }
      for (const row of grid.cells) {
        for (const cell of row) {
          expect(String(cell ?? '').length, `${p.name}: ${String(cell)}`).toBeLessThanOrEqual(4);
        }
      }
    }
  });
});

describeSharedInvariants(strassen as unknown as Page<never>);
