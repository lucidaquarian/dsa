import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { ACTIONS, bitsOf, generateMask, labels, maskSchema, WIDTH, type MaskInput } from './input';

const source = `function maskOps(n: number, p: number): void {
  const mask = 1 << p;             // a single 1, walked left into position p
  const set = n | mask;            // OR forces that bit to 1, leaving the rest alone
  const cleared = n & ~mask;       // AND with the inverted mask forces it to 0
  const toggled = n ^ mask;        // XOR flips it: 1 ^ 1 is 0 and 0 ^ 1 is 1
  const isSet = (n & mask) !== 0;  // AND keeps only that bit, so the test is non-zero
  report(set, cleared, toggled, isSet);
}
`;

const LINES: Readonly<Record<string, number>> = { set: 3, clear: 4, toggle: 5, check: 6 };

const RESULT_LABEL: Readonly<Record<string, string>> = {
  set: 'n | mask',
  clear: 'n & ~mask',
  toggle: 'n ^ mask',
  check: 'n & mask',
};

const binary = (n: number): string => bitsOf(n).join('');

export const bitMaskOps = defineAlgorithm({
  id: 'bit-mask-ops',
  name: 'Set, clear, toggle and check a bit',
  category: 'bits',
  structure: 'grid',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(1)' },
  tags: ['bitwise', 'mask', 'flags'],
  source: { ts: source },
  inputSchema: maskSchema,
  generateInput: (seed) => generateMask(seed),
  run(input: MaskInput) {
    const n = Math.max(0, Math.min(255, Math.round(input.n)));
    const position = Math.max(0, Math.min(WIDTH - 1, Math.round(input.position)));
    const action: string = (ACTIONS as readonly string[]).includes(input.action)
      ? input.action
      : 'set';
    const clearing = action === 'clear';

    const mask = 1 << position;
    const result =
      action === 'set'
        ? n | mask
        : action === 'clear'
          ? n & ~mask
          : action === 'toggle'
            ? n ^ mask
            : n & mask;

    const nBits = bitsOf(n);
    // The drawn result row comes from `result` itself: two ways of working out the same bits
    // could disagree, and then the picture and the number underneath it would not match.
    const outBits = bitsOf(result);
    const target = WIDTH - 1 - position;
    const maskRow = 1;
    const invRow = clearing ? 2 : -1;
    const outRow = clearing ? 3 : 2;

    const cells: CellValue[][] = [
      nBits.map((bit) => bit),
      // The mask starts as a plain 1 and is shifted into place, so `1 << p` is something to watch.
      Array.from({ length: WIDTH }, (_, i) => (i === WIDTH - 1 ? 1 : 0)),
    ];
    if (clearing) cells.push(Array.from({ length: WIDTH }, () => null));
    cells.push(Array.from({ length: WIDTH }, () => null));

    // A row label gets 28px in the grid, so the rows are marked with the operator and the panel
    // underneath spells the formula out. A bare pipe for OR reads as a divider, so the marks are words.
    const mark = action === 'set' ? 'or' : action === 'toggle' ? 'xor' : 'and';
    const rowLabels = clearing ? ['n', 'mask', 'inv', mark] : ['n', 'mask', mark];

    const t = GridTracer.fromCells(cells, { rowLabels, colLabels: labels() });
    const line = LINES[action] ?? 3;
    const place = 2 ** position;

    t.line(1)
      .say(
        `Bit ${String(position)} of ${String(n)} is the ${String(place)} column, and it currently ` +
          `holds ${String(nBits[target] ?? 0)}. ` +
          (action === 'check'
            ? 'A test keeps that one column and throws the other seven away, so whatever is ' +
              'left is the answer.'
            : // Setting a bit already set, or clearing one already clear, leaves the number alone,
              // and the closing step counts 0 columns changed: promising a change here would
              // contradict it on the same run.
              nBits[target] === outBits[target]
              ? 'Setting, clearing and toggling act on that one column and leave the other seven ' +
                `exactly as they were. Here that is already the ${String(outBits[target] ?? 0)} ` +
                `${clearing ? 'clearing' : 'setting'} would write, so the number comes out unchanged.`
              : 'Setting, clearing and toggling change that one column and leave the other seven ' +
                'exactly as they were, which is the whole point of a mask.'),
      )
      .highlightCell([[0, target]], 'compare');

    if (position === 0) {
      // No phase note here, deliberately. On bit 0 there is nothing to walk, so the mask stage is
      // this single step: a note on it would sit at 6.5% of the track with the next one 6.4%
      // later, and the crowding rule in `StepAxis` would hide the second below `lg` and leave the
      // axis reading one word at its own left end — the shape the 2-to-8 rule exists to refuse.
      t.line(2)
        .say('The mask is 1 << 0, which is just 1: it already sits in the rightmost column.')
        // Emitted, not merely armed, and with the same highlight the shifting branch ends on:
        // there are no shifts to carry this sentence, so it was discarded unread.
        .highlightCell([[maskRow, target]], 'found');
    } else {
      for (let shift = 1; shift <= position; shift++) {
        const from = WIDTH - shift;
        const to = WIDTH - 1 - shift;
        t.line(2).say(
          `Shift ${String(shift)} of ${plural(position, 'shift')}: the mask's single 1 now ` +
            `sits in the ${String(2 ** shift)} column rather than the ` +
            `${String(2 ** (shift - 1))} column.`,
        );
        // A run that has to walk the mask left is in two halves — build the mask, then lay it
        // against n — and the walk is the first of them, so the label goes on the shift that
        // starts it. Bit 0 skips the walk and so goes unlabelled; see the branch above.
        if (shift === 1) t.phase('build mask');
        t.setCell(maskRow, from, 0);
        t.setCell(maskRow, to, 1);
      }
      t.line(2)
        .say(
          `1 << ${String(position)} is ${String(mask)}: a single 1 in the ${String(place)} ` +
            'column, and 0 everywhere else.',
        )
        .highlightCell([[maskRow, target]], 'found');
    }

    if (clearing) {
      for (let i = 0; i < WIDTH; i++) {
        const flipped = i === target ? 0 : 1;
        t.line(4).say(
          i === target
            ? `Inverting the mask turns its one 1 into a 0 — the only column that will be forced.`
            : `Inverting the mask turns the ${String(2 ** (WIDTH - 1 - i))} column into a 1, so ANDing will leave n alone there.`,
        );
        // Clearing is the one action with a middle phase: the mask is rewritten before it is used.
        if (i === 0) t.phase('invert');
        t.setCell(invRow, i, flipped);
      }
      t.highlightCell([[invRow, target]], 'compare');
    }

    for (let i = 0; i < WIDTH; i++) {
      const source1 = nBits[i] ?? 0;
      const bit = outBits[i] ?? 0;
      const sources: CellRef[] = [
        [0, i],
        [clearing ? invRow : maskRow, i],
      ];
      const columnPlace = 2 ** (WIDTH - 1 - i);
      t.line(line).say(
        i === target
          ? `The ${String(columnPlace)} column is the one the mask picks out: ` +
              `${String(source1)} becomes ${String(bit)}.`
          : // AND's neutral element is 1, not 0, so a plain mask of zeroes is neutral under
            // OR and XOR but destructive under AND: `check` wipes every other column out.
            action === 'check'
            ? `The mask holds 0 in the ${String(columnPlace)} column, and 0 AND anything is 0, ` +
              `so the ${String(source1)} in n is discarded rather than copied down.`
            : `The mask is neutral in the ${String(columnPlace)} column, so the ` +
              `${String(source1)} in n is copied straight down.`,
      );
      // The second phase, labelled with the expression it is working through rather than with
      // the word 'apply': the formula is the one thing that differs between the four actions.
      if (i === 0) t.phase(RESULT_LABEL[action] ?? 'result');
      t.highlightCell([...sources, [outRow, i] as CellRef], 'compare');
      t.setCell(outRow, i, bit);
      t.dependency([outRow, i], sources);
    }

    const changed = bitsOf(n).filter((bit, i) => bit !== bitsOf(result)[i]).length;
    const closing =
      action === 'check'
        ? `Everything but the ${String(place)} column has been wiped out, so the answer is ` +
          `whether anything is left: ${String(result)} is ${result === 0 ? 'zero, so bit ' + String(position) + ' is clear' : 'not zero, so bit ' + String(position) + ' is set'}. ` +
          'Reading the value rather than comparing it to the mask is deliberate — the test works ' +
          'unchanged for a mask covering several bits.'
        : `${String(n)} became ${String(result)}, and ${plural(changed, 'column')} changed. ` +
          (action === 'set'
            ? 'OR can only add 1s, so setting a bit already set is harmless.'
            : action === 'clear'
              ? 'AND can only remove 1s, so clearing a bit already clear is harmless.'
              : 'XOR is its own undo: toggling the same bit twice returns the original number.');

    t.line(7)
      .say(closing)
      .highlightCell(
        action === 'check'
          ? [[outRow, target]]
          : Array.from({ length: WIDTH }, (_, i): CellRef => [outRow, i]),
        'found',
      );
    // The walk down the columns leaves its marker on the last one; put it back on the column the
    // mask actually named, which is the one the whole page is about.
    t.highlightCell(
      [
        [0, target],
        [maskRow, target],
      ],
      'compare',
    );

    t.auxiliary('result', 'map', {
      n: `${String(n)} = ${binary(n)}`,
      mask: `1 << ${String(position)} = ${String(mask)}`,
      [RESULT_LABEL[action] ?? 'result']: `${String(result)} = ${binary(result)}`,
      'columns changed': changed,
    });
    return t.finish();
  },
});
