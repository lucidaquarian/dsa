import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { createGridSnapshot, gridFromCells } from '@/engine/reducers/grid';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { generateStrassen, strassenSchema, type StrassenInput } from './divideInput';

const source = `function strassen(A: number[][], B: number[][]): number[][] {
  const [[a, b], [c, d]] = A, [[e, f], [g, h]] = B;
  const m1 = (a + d) * (e + h);
  const m2 = (c + d) * e;
  const m3 = a * (f - h);
  const m4 = d * (g - e);
  const m5 = (a + b) * h;
  const m6 = (c - a) * (e + f);
  const m7 = (b - d) * (g + h);
  const c11 = m1 + m4 - m5 + m7, c12 = m3 + m5;
  const c21 = m2 + m4, c22 = m1 - m2 + m3 + m6;
  return [[c11, c12], [c21, c22]];
}
`;

const A = 'a';
const B = 'b';
const M = 'm';
const C = 'c';

const left = (event: EventMap['grid']): PanelEvent => ({ name: A, kind: 'grid', event });
const right = (event: EventMap['grid']): PanelEvent => ({ name: B, kind: 'grid', event });
const rows = (event: EventMap['grid']): PanelEvent => ({ name: M, kind: 'grid', event });
const out = (event: EventMap['grid']): PanelEvent => ({ name: C, kind: 'grid', event });

/** One of the seven products: which entries it draws on, and what it is called on the page. */
interface Product {
  line: number;
  leftText: string;
  rightText: string;
  /** Indices into a, b, c, d and into e, f, g, h, so the entries used can be lit up. */
  from: number[];
  to: number[];
  /**
   * Every product goes through `mul`, so the page counts the multiplications it really does
   * rather than asserting a seven it was told. Working a term out as a·f − a·h would give the
   * same number and cost two; the count is the only thing that notices.
   */
  value: (v: number[], mul: (p: number, q: number) => number) => number;
}

const at = (v: readonly number[], i: number): number => v[i] ?? 0;

const PRODUCTS: Product[] = [
  {
    line: 3,
    leftText: 'a+d',
    rightText: 'e+h',
    from: [0, 3],
    to: [0, 3],
    value: (v, mul) => mul(at(v, 0) + at(v, 3), at(v, 4) + at(v, 7)),
  },
  {
    line: 4,
    leftText: 'c+d',
    rightText: 'e',
    from: [2, 3],
    to: [0],
    value: (v, mul) => mul(at(v, 2) + at(v, 3), at(v, 4)),
  },
  {
    line: 5,
    leftText: 'a',
    rightText: 'f-h',
    from: [0],
    to: [1, 3],
    value: (v, mul) => mul(at(v, 0), at(v, 5) - at(v, 7)),
  },
  {
    line: 6,
    leftText: 'd',
    rightText: 'g-e',
    from: [3],
    to: [2, 0],
    value: (v, mul) => mul(at(v, 3), at(v, 6) - at(v, 4)),
  },
  {
    line: 7,
    leftText: 'a+b',
    rightText: 'h',
    from: [0, 1],
    to: [3],
    value: (v, mul) => mul(at(v, 0) + at(v, 1), at(v, 7)),
  },
  {
    line: 8,
    leftText: 'c-a',
    rightText: 'e+f',
    from: [2, 0],
    to: [0, 1],
    value: (v, mul) => mul(at(v, 2) - at(v, 0), at(v, 4) + at(v, 5)),
  },
  {
    line: 9,
    leftText: 'b-d',
    rightText: 'g+h',
    from: [1, 3],
    to: [2, 3],
    value: (v, mul) => mul(at(v, 1) - at(v, 3), at(v, 6) + at(v, 7)),
  },
];

/** Each entry of the answer, as a signed combination of the seven products. */
const COMBINE: { line: number; cell: CellRef; text: string; terms: [number, number][] }[] = [
  {
    line: 10,
    cell: [0, 0],
    text: 'M1 + M4 − M5 + M7',
    terms: [
      [0, 1],
      [3, 1],
      [4, -1],
      [6, 1],
    ],
  },
  {
    line: 10,
    cell: [0, 1],
    text: 'M3 + M5',
    terms: [
      [2, 1],
      [4, 1],
    ],
  },
  {
    line: 11,
    cell: [1, 0],
    text: 'M2 + M4',
    terms: [
      [1, 1],
      [3, 1],
    ],
  },
  {
    line: 11,
    cell: [1, 1],
    text: 'M1 − M2 + M3 + M6',
    terms: [
      [0, 1],
      [1, -1],
      [2, 1],
      [5, 1],
    ],
  },
];

const cellOf = (index: number): CellRef => [index < 2 ? 0 : 1, index % 2];

/** A factor written with a sign is a sum or difference of entries; a bare one is a single entry. */
const isCombination = (text: string): boolean => /[+-]/.test(text);

/**
 * How a product's two factors are shaped. Four of the seven multiply a combination by a plain
 * entry, so the sentence has to read the row it is writing rather than claim one shape for all
 * seven and contradict the table beside it.
 */
function shapeOf(product: Product): string {
  const leftIsSum = isCombination(product.leftText);
  const rightIsSum = isCombination(product.rightText);
  if (leftIsSum && rightIsSum) return 'Both factors are combinations of entries.';
  const bare = leftIsSum ? product.rightText : product.leftText;
  return `One factor is the single entry ${bare}, the other a combination.`;
}

/** The eight products the definition asks for, in the order the narration reads them out. */
function multiply(v: readonly number[]): number[] {
  return [
    at(v, 0) * at(v, 4),
    at(v, 1) * at(v, 6),
    at(v, 0) * at(v, 5),
    at(v, 1) * at(v, 7),
    at(v, 2) * at(v, 4),
    at(v, 3) * at(v, 6),
    at(v, 2) * at(v, 5),
    at(v, 3) * at(v, 7),
  ];
}

export const strassen = defineAlgorithm({
  id: 'strassen',
  name: 'Strassen matrix multiplication',
  category: 'maths',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n^2.807)', average: 'O(n^2.807)', worst: 'O(n^2.807)' },
    space: 'O(n²)',
  },
  tags: ['divide-and-conquer', 'matrix', 'arithmetic', 'conceptual'],
  source: { ts: source },
  inputSchema: strassenSchema,
  generateInput: (seed) => generateStrassen(seed),
  run(input: StrassenInput) {
    const v = Array.from({ length: 8 }, (_, i) => Math.round(input.values[i] ?? 1));
    const cells = (offset: number): CellValue[][] => [
      [at(v, offset), at(v, offset + 1)],
      [at(v, offset + 2), at(v, offset + 3)],
    ];
    const t = CompositeTracer.of(
      [
        {
          name: A,
          kind: 'grid',
          title: 'A',
          state: gridFromCells(cells(0), { rowLabels: ['a b', 'c d'] }),
        },
        {
          name: B,
          kind: 'grid',
          title: 'B',
          state: gridFromCells(cells(4), { rowLabels: ['e f', 'g h'] }),
        },
        {
          name: M,
          kind: 'grid',
          title: 'seven products',
          state: createGridSnapshot(7, 3, {
            rowLabels: PRODUCTS.map((_, i) => `M${i + 1}`),
            colLabels: ['left', 'right', 'M'],
          }),
        },
        {
          name: C,
          kind: 'grid',
          title: 'C = A·B',
          state: createGridSnapshot(2, 2, { rowLabels: ['1', '2'] }),
        },
      ],
      { weights: [1, 1, 2, 1], direction: 'row' },
    );

    t.line(2)
      .say(
        'Write A as a b over c d and B as e f over g h. Each entry of the product is a row of A ' +
          'against a column of B, so the obvious method works out eight products — ae, bg, af, ' +
          'bh, ce, dg, cf and dh — and adds them in pairs. Strassen gets the same four answers ' +
          'from seven, by multiplying sums and differences instead of single entries.',
      )
      .note('start');

    const plain = multiply(v);
    t.line(2)
      .say(
        `Those eight products, on these numbers: ae = ${plain[0] ?? 0}, bg = ${plain[1] ?? 0}, ` +
          `af = ${plain[2] ?? 0}, bh = ${plain[3] ?? 0}, ce = ${plain[4] ?? 0}, ` +
          `dg = ${plain[5] ?? 0}, cf = ${plain[6] ?? 0}, dh = ${plain[7] ?? 0}. Count them: ` +
          'eight multiplications for a 2×2 product, and n³ of them for an n×n one.',
      )
      // Shortened from 'the obvious eight': this is a tick under the scrubber now, and a label
      // wider than about twelve characters runs into its neighbour there.
      .phase('the eight');

    let mults = 0;
    const mul = (p: number, q: number): number => {
      mults++;
      return p * q;
    };
    const values: number[] = [];
    PRODUCTS.forEach((product, i) => {
      const value = product.value(v, mul);
      values.push(value);
      t.line(product.line)
        .say(
          `M${i + 1} = (${product.leftText}) × (${product.rightText}) = ${value}. ` +
            `${shapeOf(product)} None of the seven pairs one entry of A with one entry of B ` +
            'the way the obvious method does, and that is what lets seven of them carry what ' +
            'eight plain products carry.',
        )
        .panels(
          rows({ type: 'setCell', row: i, col: 0, value: product.leftText }),
          rows({ type: 'setCell', row: i, col: 1, value: product.rightText }),
          rows({ type: 'setCell', row: i, col: 2, value }),
          rows({ type: 'highlightCell', cells: [[i, 2]], style: 'active' }),
          left({ type: 'highlightCell', cells: product.from.map(cellOf), style: 'compare' }),
          right({ type: 'highlightCell', cells: product.to.map(cellOf), style: 'compare' }),
        );
    });

    // The second half of the run: the seven products are done, and from here every step is an
    // entry of the answer being added up out of them.
    t.line(9)
      .say(
        `That is ${plural(mults, 'multiplication')}, and the obvious method needs 8. ` +
          'Nothing has been computed yet that looks like an answer — the seven products are ' +
          'combinations chosen so that the answers fall out of adding them.',
      )
      .phase('combine');
    t.line(9).panels(
      left({ type: 'highlightCell', cells: [], style: 'compare' }),
      right({ type: 'highlightCell', cells: [], style: 'compare' }),
      rows({ type: 'highlightCell', cells: [], style: 'active' }),
    );

    const answer: number[] = [];
    for (const entry of COMBINE) {
      const value = entry.terms.reduce(
        (total, [index, sign]) =>
          sign > 0 ? total + (values[index] ?? 0) : total - (values[index] ?? 0),
        0,
      );
      answer.push(value);
      const [row, col] = entry.cell;
      t.line(entry.line)
        .say(
          `C row ${row + 1}, column ${col + 1} is ${entry.text} = ${value}. Every M that is not ` +
            'wanted here cancels: the sums and differences inside them were picked for exactly ' +
            'that.',
        )
        .panels(
          out({ type: 'setCell', row, col, value }),
          rows({
            type: 'highlightCell',
            cells: entry.terms.map(([index]) => [index, 2] as CellRef),
            style: 'path',
          }),
        );
    }

    t.line(12)
      .say(
        'For 2×2 numbers this is a curiosity: seven multiplications and eighteen additions ' +
          'beats eight multiplications and four. It pays because a, b, ... h can just as well ' +
          'be blocks of a large matrix, and then each of the seven is a matrix multiplication ' +
          'of its own while the additions stay cheap. Recursing that way costs 7 sub-problems ' +
          'of half the width instead of 8, which is n^2.807 rather than n³.',
      )
      .panels(
        rows({ type: 'highlightCell', cells: [], style: 'path' }),
        out({
          type: 'highlightCell',
          cells: [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
          ],
          style: 'found',
        }),
      );
    t.auxiliary('result', 'map', {
      multiplications: mults,
      'obvious method': 8,
      additions: 18,
    });
    return t.finish();
  },
});
