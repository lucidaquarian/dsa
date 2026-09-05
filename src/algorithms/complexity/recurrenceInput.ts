import type { InputSchema } from '@/engine/registry';

/**
 * A recurrence T(n) = a·T(n/b) + f(n). Only a = 1 and a = 2 appear: the tree renderer is strictly
 * binary, and a recurrence that branches three ways would have to be drawn somewhere else. Two
 * branches are enough to reach all three cases of the theorem, which is what the page is for.
 */
export interface Recurrence {
  /** How it reads in the dropdown, and the label the page narrates. */
  label: string;
  a: number;
  b: number;
  /** f(n) as it is written, for the narration. */
  fLabel: string;
  f(n: number): number;
  /** An algorithm this recurrence actually describes, so the case is not an abstraction. */
  example: string;
}

/** Named so the lookups below have a total fallback without an assertion. */
const MERGE_SORT: Recurrence = {
  label: '2T(n/2) + n',
  a: 2,
  b: 2,
  fLabel: 'n',
  f: (n) => n,
  example: 'merge sort',
};

export const RECURRENCES: Recurrence[] = [
  MERGE_SORT,
  {
    label: '2T(n/2) + 1',
    a: 2,
    b: 2,
    fLabel: '1',
    f: () => 1,
    example: 'counting the nodes of a balanced tree',
  },
  {
    label: '2T(n/2) + n²',
    a: 2,
    b: 2,
    fLabel: 'n²',
    f: (n) => n * n,
    example: 'a split whose combine step is quadratic',
  },
  {
    label: 'T(n/2) + 1',
    a: 1,
    b: 2,
    fLabel: '1',
    f: () => 1,
    example: 'binary search',
  },
];

export interface RecurrenceInput {
  recurrence: string;
  /**
   * A string, not a number, because a select field's value is one of its option strings and the
   * input panel matches on identity. A generator returning the number 16 left the panel showing
   * its default of 8 while the run used 16 — the page and the controls disagreeing about what was
   * on screen.
   */
  n: string;
}

/** Powers of the branching factor, so the tree is exactly as deep as the arithmetic says. */
export const SIZES = [4, 8, 16] as const;

export const recurrenceSchema: InputSchema = {
  fields: [
    {
      kind: 'select',
      key: 'recurrence',
      label: 'Recurrence',
      options: RECURRENCES.map((r) => r.label),
      default: '2T(n/2) + n',
    },
    { kind: 'select', key: 'n', label: 'n', options: SIZES.map(String), default: '8' },
  ],
};

export function recurrenceOf(input: { recurrence?: string }): Recurrence {
  return RECURRENCES.find((r) => r.label === input.recurrence) ?? MERGE_SORT;
}

export function sizeOf(input: { n?: number | string }): number {
  const n = Number(input.n);
  return SIZES.some((size) => size === n) ? n : 8;
}

/**
 * All four recurrences in turn, at a size whose tree fits on screen. Sixteen with two branches is
 * thirty-one nodes, which is more than the drawing can hold, so it is only offered for the
 * single-branch recurrence.
 */
export function generateRecurrenceInput(seed: number): RecurrenceInput {
  const r = RECURRENCES[seed % RECURRENCES.length] ?? MERGE_SORT;
  return { recurrence: r.label, n: r.a === 1 ? '16' : '8' };
}

/** log_b(a), the exponent of the critical function n^(log_b a). */
export function criticalExponent(a: number, b: number): number {
  return Math.log2(a) / Math.log2(b);
}

/** n^(log_b a), written the way it should be read rather than as a power of one. */
export function criticalLabel(a: number, b: number): string {
  const e = criticalExponent(a, b);
  if (Math.abs(e) < 1e-9) return '1';
  if (Math.abs(e - 1) < 1e-9) return 'n';
  return `n^${String(Math.round(e * 100) / 100)}`;
}

/**
 * Which case of the theorem applies, decided by measuring rather than by looking the answer up:
 * f(n) is divided by the critical function at two sizes a thousand-fold apart, and the direction
 * that ratio moves in is the case. Storing the case alongside each recurrence would have meant the
 * page and its test agreeing with each other about something neither had worked out.
 */
export function classify(a: number, b: number, f: (n: number) => number): 1 | 2 | 3 {
  const e = criticalExponent(a, b);
  const at = (n: number): number => f(n) / Math.pow(n, e);
  const small = at(1024);
  const large = at(1024 * 1024);
  if (large > small * 4) return 3;
  if (small > large * 4) return 1;
  return 2;
}

/** What the theorem concludes, built from the case rather than quoted alongside it. */
export function verdict(r: Recurrence): { case: 1 | 2 | 3; answer: string } {
  const which = classify(r.a, r.b, (n) => r.f(n));
  const crit = criticalLabel(r.a, r.b);
  if (which === 1) return { case: 1, answer: `Θ(${crit})` };
  if (which === 3) return { case: 3, answer: `Θ(${r.fLabel})` };
  return { case: 2, answer: crit === '1' ? 'Θ(log n)' : `Θ(${crit} log n)` };
}

/** Total work at each depth of the tree: a^d nodes, each costing f(n / b^d). Leaves cost one. */
export function workByLevel(r: Recurrence, n: number): number[] {
  const levels: number[] = [];
  for (let size = n, d = 0; size >= 1; size = size / r.b, d++) {
    const count = Math.pow(r.a, d);
    levels.push(size <= 1 ? count : count * r.f(size));
  }
  return levels;
}
