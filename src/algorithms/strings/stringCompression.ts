import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer, codePoints } from '@/engine/tracer';
import { generateRunsInput, MAX_RUNS_TEXT, runsSchema, type RunsInput } from './toolsInput';

const source = `function compress(chars: string[]): number {
  let write = 0;
  for (let read = 0; read < chars.length; ) {
    const c = chars[read];
    let run = 0;
    while (read < chars.length && chars[read] === c) { read++; run++; }
    chars[write++] = c;                                             // the character always
    if (run > 1) for (const d of String(run)) chars[write++] = d;   // the count only if it repeats
  }
  return write;
}
`;

/** The in-place form: character first, and the count only when the run is longer than one. */
export function compressInPlace(text: readonly string[]): string {
  let out = '';
  for (let read = 0; read < text.length;) {
    const c = text[read] ?? '';
    let run = 0;
    while (read < text.length && text[read] === c) {
      read++;
      run++;
    }
    out += c;
    if (run > 1) out += String(run);
  }
  return out;
}

export const stringCompression = defineAlgorithm({
  id: 'string-compression',
  name: 'In-place string compression',
  category: 'string',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['compression', 'two-pointers', 'in-place', 'runs'],
  source: { ts: source },
  inputSchema: runsSchema('aabcccccaaa'),
  generateInput: generateRunsInput,
  run(input: RunsInput) {
    const text = Array.from(input.text).slice(0, MAX_RUNS_TEXT);
    const n = text.length;
    const t = ArrayTracer.fromString(text.join(''));

    if (n === 0) {
      t.line(2).say('An empty array compresses to nothing, and the write pointer stays at 0.');
      t.auxiliary('compress', 'map', { compressed: '(empty)', length: 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        'This is run-length encoding written to fit back into the array it came from. Two changes ' +
          'make that possible: the character comes first and the count second, and a run of one ' +
          'gets no count at all. That second rule is what stops the result ever being longer than ' +
          'the input — which is what lets it be written in place.',
      )
      .pointer('read', 0);
    t.pointer('write', 0);

    let write = 0;
    let read = 0;
    let runs = 0;
    let singles = 0;
    // Highlights replace per style, so the written prefix has to be re-sent as it grows.
    const written: number[] = [];

    while (read < n) {
      const c = text[read] ?? '';
      const start = read;
      let run = 0;
      while (read < n && text[read] === c) {
        read++;
        run++;
      }
      runs++;
      if (run === 1) singles++;

      t.line(6)
        .say(
          `The run starting at ${String(start)} is ${plural(run, 'copy', 'copies')} of '${c}'. ` +
            `read has moved to ${String(read)}; write is still at ${String(write)}, ` +
            `${plural(read - write, 'place')} behind it — which is why writing here cannot ` +
            'overwrite anything still to be read.',
        )
        .highlight(
          Array.from({ length: run }, (_, k) => start + k),
          'compare',
        );
      t.pointer('read', read < n ? read : null);

      t.line(7)
        .say(`Write '${c}' at ${String(write)}.`)
        .set(write, codePoints(c)[0] ?? 32);
      written.push(write);
      write++;
      // write can land one past the end, where there is no cell to point at.
      t.pointer('write', write < n ? write : null);

      if (run > 1) {
        for (const digit of String(run)) {
          t.line(8)
            .say(
              `The run repeats, so its length follows: write '${digit}' at ${String(write)}. ` +
                'A run of one would stop here with no count at all, which is the rule that keeps ' +
                'the result from growing.',
            )
            .set(write, codePoints(digit)[0] ?? 48);
          written.push(write);
          write++;
          t.pointer('write', write < n ? write : null);
        }
      }
      t.highlight([...written], 'visited');
    }

    const answer = compressInPlace(text);

    t.line(10)
      .say(
        `read reached the end and write stopped at ${String(write)}, so the answer is the first ` +
          `${plural(write, 'character')}: "${answer}". Everything past that is stale — the old ` +
          `text, still sitting where it was, and the caller is told to ignore it. ` +
          `${plural(runs, 'run')}, ${
            singles === 0
              ? 'none of them single'
              : `${plural(singles, 'of them', 'of them')} single and written without a count`
          }, and the array never grew: ${plural(n, 'character')} in, ` +
          `${plural(write, 'character')} out.`,
      )
      .highlight([...written], 'found');
    if (write < n)
      t.highlight(
        Array.from({ length: n - write }, (_, k) => write + k),
        'muted',
      );
    t.pointer('read', null);
    t.pointer('write', null);
    t.auxiliary('compress', 'map', {
      text: text.join(''),
      compressed: answer,
      length: write,
      'runs of one': singles,
    });
    return t.finish();
  },
});
