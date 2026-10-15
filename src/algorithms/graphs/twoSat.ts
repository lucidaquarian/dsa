import { plural } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { componentIndex, stronglyConnected } from './scc';

const source = `function twoSat(clauses: Clause[], n: number): boolean[] | null {
  const g = new Graph(2 * n);                     // one node per literal
  for (const [a, b] of clauses) {
    g.addEdge(-a, b);                             // a is false, so b has to be true
    g.addEdge(-b, a);                             // b is false, so a has to be true
  }
  const comp = sccIndex(g);                       // a sink component is numbered first
  for (let i = 1; i <= n; i++) {
    if (comp.get(i) === comp.get(-i)) return null;  // x with not-x: unsatisfiable
  }
  const value: boolean[] = [];
  for (let i = 1; i <= n; i++) {
    value[i] = comp.get(i) < comp.get(-i);        // the literal nearer a sink is the true one
  }
  return value;
}
`;

/** A clause is a pair of signed variable numbers: `[1, -2]` is `x1 or not-x2`. */
export interface TwoSatFormula {
  vars: number;
  clauses: [number, number][];
}

export interface TwoSatInput {
  formula: string;
}

const CHAIN: TwoSatFormula = {
  vars: 3,
  clauses: [
    [1, 2],
    [-1, 3],
    [-2, -3],
    [1, -3],
  ],
};

const LADDER: TwoSatFormula = {
  vars: 4,
  clauses: [
    [1, 2],
    [-2, 3],
    [-3, 4],
    [-1, -4],
    [2, 4],
  ],
};

/**
 * The smallest contradiction there is: the four clauses on x1 and x2 say x1 implies x2 implies
 * not-x1, and back again, so both literals of x1 end up in one component. x3 is along for the
 * ride, to keep the drawing the same shape as the satisfiable instances.
 */
const CLASH: TwoSatFormula = {
  vars: 3,
  clauses: [
    [1, 2],
    [1, -2],
    [-1, 2],
    [-1, -2],
    [2, 3],
  ],
};

export const FORMULAS: Record<string, TwoSatFormula> = {
  'chain (satisfiable)': CHAIN,
  'ladder (satisfiable)': LADDER,
  'clash (unsatisfiable)': CLASH,
};

export const FORMULA_NAMES: string[] = Object.keys(FORMULAS);

export function formulaOf(input: TwoSatInput): TwoSatFormula {
  return FORMULAS[input.formula] ?? CHAIN;
}

const nodeOf = (literal: number): string => (literal > 0 ? `p${literal}` : `n${-literal}`);
const nameOf = (literal: number): string => (literal > 0 ? `x${literal}` : `!x${-literal}`);
const clauseText = (clause: [number, number]): string =>
  `${nameOf(clause[0])} ∨ ${nameOf(clause[1])}`;

/**
 * A literal and its negation share a row, so the pair the whole method is about is one glance
 * apart. Every node carries a position, which switches the force layout off entirely.
 */
function implicationSpec(formula: TwoSatFormula): GraphSpec {
  const nodes: GraphSpec['nodes'] = [];
  for (let i = 1; i <= formula.vars; i++) {
    const y = (i - 0.5) / formula.vars;
    nodes.push({ id: `p${i}`, label: `x${i}`, pos: { x: 0.27, y } });
    nodes.push({ id: `n${i}`, label: `!x${i}`, pos: { x: 0.73, y } });
  }
  return { directed: true, weighted: false, nodes, edges: [] };
}

const twoSatSchema: InputSchema = {
  fields: [
    {
      kind: 'select',
      key: 'formula',
      label: 'Formula',
      options: FORMULA_NAMES,
      default: FORMULA_NAMES[0] ?? 'chain (satisfiable)',
    },
  ],
};

export const twoSat = defineAlgorithm({
  id: 'two-sat',
  name: '2-SAT via strongly connected components',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n + m)', average: 'O(n + m)', worst: 'O(n + m)' },
    space: 'O(n + m)',
  },
  tags: ['satisfiability', 'scc', 'implication-graph', 'directed', 'reduction'],
  source: { ts: source },
  inputSchema: twoSatSchema,
  generateInput: (seed): TwoSatInput => ({
    formula: FORMULA_NAMES[seed % FORMULA_NAMES.length] ?? 'chain (satisfiable)',
  }),
  run(input: TwoSatInput) {
    const formula = formulaOf(input);
    const t = GraphTracer.fromSpec(implicationSpec(formula));
    /** Arc id per ordered pair, so a repeated implication is pointed at rather than drawn twice. */
    const arcs = new Map<string, string>();
    let drawn = 0;

    t.line(2)
      .say(
        `Every literal gets a node: ${plural(formula.vars, 'variable')} make ` +
          `${plural(2 * formula.vars, 'node')}, each beside its own negation. A clause is not ` +
          `stored as a clause at all — it is stored as the two implications it forces.`,
      )
      .auxiliary('clauses', 'array', formula.clauses.map(clauseText));
    // The four stages of the reduction, in order: draw the implications, find the components,
    // check each variable against its negation, then read the assignment off the numbering.
    t.line(2).phase('implications');

    const implication = (from: number, to: number, line: number, message: string): string => {
      const key = `${nodeOf(from)}>${nodeOf(to)}`;
      const existing = arcs.get(key);
      if (existing !== undefined) {
        t.line(line)
          .say(`${message} That arc is already on the drawing.`)
          .highlightEdge([existing], 'active');
        return existing;
      }
      const id = `a${drawn++}`;
      arcs.set(key, id);
      t.line(line).say(message).addEdge(id, nodeOf(from), nodeOf(to));
      return id;
    };

    for (const clause of formula.clauses) {
      const [a, b] = clause;
      const first = implication(
        -a,
        b,
        4,
        `${clauseText(clause)}: if ${nameOf(a)} is false then ${nameOf(b)} must be true.`,
      );
      const second = implication(
        -b,
        a,
        5,
        `And the other way round: if ${nameOf(b)} is false then ${nameOf(a)} must be true.`,
      );
      t.line(3)
        .say(`Both halves of ${clauseText(clause)} are now arcs.`)
        .highlightEdge([first, second], 'compare');
    }
    t.highlightEdge([], 'active');

    // ---- components -------------------------------------------------------
    const components = stronglyConnected(t.ids(), (u) => t.neighbors(u).map((nb) => nb.to));
    const comp = componentIndex(components);
    t.line(7)
      .say(
        `Implication is transitive, so anything reachable from a literal is forced by it. ` +
          `Two literals that reach each other must therefore agree — and a strongly connected ` +
          `component is exactly a set of literals that all reach each other.`,
      )
      .highlightEdge([], 'compare');
    t.line(7).phase('components');
    components.forEach((group, k) => {
      t.line(7)
        .say(
          `Component ${k}: ${group.map((id) => t.label(id)).join(', ')}. ` +
            `Every literal in it is forced to the same value as every other.`,
        )
        .highlightNode(group, 'active');
      for (const id of group) t.setNodeMeta(id, 'c', k);
    });

    // ---- the verdict ------------------------------------------------------
    t.line(8)
      .say(
        `${plural(components.length, 'component')} in all. Now the only question left: does any ` +
          `variable share a component with its own negation?`,
      )
      .highlightNode([], 'active');
    t.line(8).phase('verdict');

    let clash: number | null = null;
    for (let i = 1; i <= formula.vars; i++) {
      const yes = comp.get(`p${i}`) ?? 0;
      const no = comp.get(`n${i}`) ?? 0;
      if (yes === no) {
        clash = i;
        t.line(9)
          .say(
            `x${i} and !x${i} are both in component ${yes}, so each implies the other. ` +
              `No value for x${i} can hold, and the formula is unsatisfiable.`,
          )
          .highlightNode([`p${i}`, `n${i}`], 'error');
        break;
      }
      t.line(9)
        .say(`x${i} is in component ${yes} and !x${i} in component ${no}: no contradiction here.`)
        .highlightNode([`p${i}`, `n${i}`], 'compare');
    }

    if (clash !== null) {
      t.line(9)
        .say(
          `Unsatisfiable. The witness is x${clash} alone: no assignment can satisfy a formula ` +
            `whose implications force a variable to disagree with itself.`,
        )
        .auxiliary('result', 'map', { verdict: 'unsatisfiable', clash: `x${clash}` });
      return t.finish();
    }

    // ---- reading the assignment off the order -----------------------------
    t.highlightNode([], 'compare');
    const chosen: string[] = [];
    const values: boolean[] = [];
    for (let i = 1; i <= formula.vars; i++) {
      const yes = comp.get(`p${i}`) ?? 0;
      const no = comp.get(`n${i}`) ?? 0;
      const value = yes < no;
      values.push(value);
      chosen.push(value ? `p${i}` : `n${i}`);
      t.line(13)
        .say(
          `Components are numbered as the search finished them, so a lower number is nearer a ` +
            `sink — nothing it implies lies outside it. ${nameOf(value ? i : -i)} is the one in ` +
            `the lower component, so x${i} is ${value ? 'true' : 'false'}.`,
        )
        .highlightNode([...chosen], 'found');
      if (i === 1) t.line(13).phase('read off');
    }

    const assignment = values.map((value, k) => `x${k + 1}=${value ? 'T' : 'F'}`).join(' ');
    t.line(15)
      .say(
        `Satisfiable: ${assignment.split(' ').join(', ')}. Taking the literal in the lower ` +
          `component can never pick both ends of an implication the wrong way round, which is ` +
          `why one pass over the components is enough.`,
      )
      .auxiliary('result', 'map', { verdict: 'satisfiable', assignment });
    return t.finish();
  },
});
