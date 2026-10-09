import { describe, expect, it } from 'vitest';
import { masterTheorem } from '@/algorithms/complexity/masterTheorem';
import { npCompleteness } from '@/algorithms/complexity/npCompleteness';
import {
  classify,
  criticalLabel,
  generateRecurrenceInput,
  RECURRENCES,
  SIZES,
  verdict,
  workByLevel,
  type Recurrence,
} from '@/algorithms/complexity/recurrenceInput';
import {
  FOCUSES,
  generateNpInput,
  PROBLEMS,
  reachableFromSat,
  REDUCTIONS,
} from '@/algorithms/complexity/npInput';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastTree = (trace: Trace<'tree'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastGraph = (trace: Trace<'graph'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const aux = (state: { auxiliary: Record<string, { state: unknown }> }, name: string): unknown =>
  state.auxiliary[name]?.state;

function byLabel(label: string): Recurrence {
  const found = RECURRENCES.find((r) => r.label === label);
  if (!found) throw new Error(`No recurrence labelled ${label}`);
  return found;
}

describe('Recurrences and the master theorem', () => {
  it('reaches the answer every textbook gives, stated here independently', () => {
    // These four lines are the expected output written out by hand, not read from RECURRENCES.
    // The page derives the case by measuring f(n) against the critical function; if that
    // derivation were replaced by a lookup table, both sides would move together and this test
    // is the only thing that would notice.
    const want: [string, 1 | 2 | 3, string][] = [
      ['2T(n/2) + n', 2, 'Θ(n log n)'],
      ['2T(n/2) + 1', 1, 'Θ(n)'],
      ['2T(n/2) + n²', 3, 'Θ(n²)'],
      ['T(n/2) + 1', 2, 'Θ(log n)'],
    ];
    for (const [label, which, answer] of want) {
      const r = byLabel(label);
      expect(verdict(r), label).toEqual({ case: which, answer });
    }
    expect(RECURRENCES).toHaveLength(want.length);
  });

  it('classifies by measuring the two functions, not by their names', () => {
    // Handed a recurrence that is in none of the presets, the classifier still has to be right.
    expect(classify(4, 2, (n) => n)).toBe(1); // n vs n^2: leaves win
    expect(classify(4, 2, (n) => n * n)).toBe(2); // n^2 vs n^2: level
    expect(classify(4, 2, (n) => n * n * n)).toBe(3); // n^3 vs n^2: root wins
    expect(classify(1, 2, () => 1)).toBe(2); // 1 vs 1: level, and the log comes from the depth
  });

  it('writes the critical function the way it should be read', () => {
    expect(criticalLabel(2, 2)).toBe('n');
    expect(criticalLabel(1, 2)).toBe('1');
    expect(criticalLabel(4, 2)).toBe('n^2');
  });

  it('costs each level a^d times f(n / b^d), and the leaves one call each', () => {
    // Stated from the definition. For 2T(n/2) + n at n = 8 every level costs 8, which is exactly
    // why that recurrence is n log n; for 2T(n/2) + 1 the levels double, and for + n^2 they halve.
    expect(workByLevel(byLabel('2T(n/2) + n'), 8)).toEqual([8, 8, 8, 8]);
    expect(workByLevel(byLabel('2T(n/2) + 1'), 8)).toEqual([1, 2, 4, 8]);
    expect(workByLevel(byLabel('2T(n/2) + n²'), 8)).toEqual([64, 32, 16, 8]);
    expect(workByLevel(byLabel('T(n/2) + 1'), 8)).toEqual([1, 1, 1, 1]);
  });

  it('draws a tree with a node per call and the work under each one', () => {
    for (const label of RECURRENCES.map((r) => r.label)) {
      const r = byLabel(label);
      const n = 8;
      const last = lastTree(masterTheorem.run({ recurrence: label, n: String(n) }));
      const depth = Math.round(Math.log2(n) / Math.log2(r.b));
      // A tree of a branches and this depth has (a^(d+1) - 1) / (a - 1) nodes, or d + 1 when a = 1.
      const expected = r.a === 1 ? depth + 1 : (Math.pow(r.a, depth + 1) - 1) / (r.a - 1);
      expect(Object.keys(last.nodes).length, label).toBe(expected);
      // Every node carries the work its own call does, which is the label the argument reads off.
      for (const node of Object.values(last.nodes))
        expect(node.meta.w, `${label}: ${node.value}`).toBeDefined();
    }
  });

  it('reports each level total on screen, matching the closed form', () => {
    const label = '2T(n/2) + n²';
    const trace = masterTheorem.run({ recurrence: label, n: '8' });
    const totals = aux(lastTree(trace), 'work') as Record<string, string | number>;
    const levels = workByLevel(byLabel(label), 8);
    levels.forEach((value, d) => {
      expect(String(totals[`level ${String(d)}`]), `level ${String(d)}`).toBe(String(value));
    });
    expect(totals.case).toBe(3);
    expect(totals.total).toBe('Θ(n²)');
  });

  it('offers every case in the dropdown, so the page is not about one of the three', () => {
    const cases = new Set(RECURRENCES.map((r) => verdict(r).case));
    expect([...cases].sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });

  it('generates an n the input panel can actually show', () => {
    // A select's value has to be one of its option strings. Returning the number 16 left the
    // panel displaying its default of 8 while the run used 16, so the controls described a
    // different page from the one being drawn.
    const options = SIZES.map(String);
    for (let seed = 0; seed < 8; seed++) {
      const input = generateRecurrenceInput(seed);
      expect(options, `seed ${String(seed)}`).toContain(input.n);
      expect(RECURRENCES.map((r) => r.label)).toContain(input.recurrence);
    }
  });

  it('never generates a tree too big to read', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateRecurrenceInput(seed);
      const nodes = Object.keys(lastTree(masterTheorem.run(input)).nodes).length;
      expect(nodes, `seed ${String(seed)}`).toBeLessThanOrEqual(15);
      expect(nodes, `seed ${String(seed)}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const input = generateRecurrenceInput(seed);
      const a = masterTheorem.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(masterTheorem.run(input).events));
      expectValidLineReferences(masterTheorem, a);
    }
    for (const r of RECURRENCES)
      expectValidLineReferences(masterTheorem, masterTheorem.run({ recurrence: r.label, n: '4' }));
  });
});

describe('P, NP, and what a reduction buys', () => {
  it('reaches exactly the nine problems Karp reached, and neither of the easy two', () => {
    // Named here rather than filtered out of PROBLEMS, so removing the `easy` flag from 2SAT
    // would fail this instead of quietly widening what the page claims.
    expect(reachableFromSat().sort()).toEqual(
      ['3col', '3sat', 'clique', 'ham', 'is', 'part', 'sat', 'subset', 'tsp'].sort(),
    );
    expect(reachableFromSat()).not.toContain('2sat');
    expect(reachableFromSat()).not.toContain('2col');
  });

  it('marks every reached problem NP-complete on the drawing, and the other two as P', () => {
    const last = lastGraph(npCompleteness.run({ focus: FOCUSES[0] ?? '' }));
    const reached = new Set(reachableFromSat());
    for (const p of PROBLEMS)
      expect(last.nodes[p.id]?.meta.c, p.label).toBe(reached.has(p.id) ? 'NPC' : 'P');
  });

  it('uses one reduction per problem after the first, and every edge it draws is one', () => {
    const last = lastGraph(npCompleteness.run({ focus: FOCUSES[0] ?? '' }));
    const summary = aux(last, 'so far') as Record<string, number>;
    // Cook-Levin gives the first for free; each further problem costs exactly one reduction.
    expect(summary['NP-complete']).toBe(reachableFromSat().length);
    expect(summary.reductions).toBe(reachableFromSat().length - 1);
    expect(summary['in P']).toBe(2);
    for (const edge of Object.values(last.edges))
      expect(
        REDUCTIONS.some((r) => r.from === edge.from && r.to === edge.to),
        `${edge.from} -> ${edge.to}`,
      ).toBe(true);
  });

  it('starts every reduction from a problem already known to be hard', () => {
    // A reduction from a problem nobody has placed yet proves nothing. Walking the list in order
    // and checking the source is already in hand is the argument's one structural requirement.
    const hard = new Set(['sat']);
    for (const r of REDUCTIONS) {
      expect(hard.has(r.from), `${r.from} before ${r.to}`).toBe(true);
      hard.add(r.to);
    }
  });

  it('says which way the missing reduction runs, rather than denying both ways', () => {
    // 2SAT and 2COL are in P, so they are in NP, so Cook-Levin already maps them into SAT --
    // the step two paragraphs earlier on this very page. Only the reverse is unknown. A sentence
    // that calls the easy problems unreachable in either direction contradicts the page itself
    // and teaches the reader that reductions cannot run from easy problems to hard ones.
    const trace = npCompleteness.run({ focus: FOCUSES[0] ?? '' });
    const easy = PROBLEMS.filter((p) => p.easy).map((p) => p.id);
    const step = trace.events.find(
      (e) =>
        e.type === 'highlightNode' &&
        e.style === 'compare' &&
        easy.every((id) => e.ids.includes(id)),
    );
    const said = step?.message ?? '';
    expect(said, 'the step that presents the two easy problems').not.toBe('');
    expect(said).toContain('from an NP-complete problem into');
    expect(said).not.toMatch(/either direction/i);
    // And it must still grant that the easy direction is available, not merely stay silent.
    expect(said).toMatch(/Cook and Levin already rewrite them as satisfiability/);
  });

  it('keeps every label inside what a graph node can hold', () => {
    for (const p of PROBLEMS) expect(p.label.length, p.name).toBeLessThanOrEqual(4);
  });

  it('places the two easy problems clear of the reduction map', () => {
    // Their having no arrow into them is the lesson; drawn directly under a cousin, the gap
    // between them reads as an edge that is not there.
    const easy = PROBLEMS.filter((p) => p.easy);
    const rest = PROBLEMS.filter((p) => !p.easy);
    for (const e of easy)
      for (const r of rest)
        if (Math.abs(e.pos.x - r.pos.x) < 0.06)
          expect(Math.abs(e.pos.y - r.pos.y), `${e.label} under ${r.label}`).toBeGreaterThan(0.18);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const input = generateNpInput(seed);
      const a = npCompleteness.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(npCompleteness.run(input).events));
      expectValidLineReferences(npCompleteness, a);
    }
    for (const focus of FOCUSES)
      expectValidLineReferences(npCompleteness, npCompleteness.run({ focus }));
  });
});
