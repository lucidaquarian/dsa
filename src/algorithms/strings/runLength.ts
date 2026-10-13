import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateRunsInput, MAX_RUNS_TEXT, runsSchema, type RunsInput } from './toolsInput';

const source = `function encode(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; ) {
    let run = 1;
    while (i + run < s.length && s[i + run] === s[i]) run++;  // how far the run goes
    out += run + s[i];                                        // count, then the character
    i += run;
  }
  return out;
}
`;

export const runLengthEncoding = defineAlgorithm({
  id: 'run-length-encoding',
  name: 'Run-length encoding',
  category: 'string',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['compression', 'runs', 'encoding'],
  source: { ts: source },
  inputSchema: runsSchema('aaabbbccccd'),
  generateInput: generateRunsInput,
  run(input: RunsInput) {
    const text = Array.from(input.text).slice(0, MAX_RUNS_TEXT);
    const n = text.length;
    /** Characters as this page draws and counts them: code points, not UTF-16 units. */
    const cpLength = (value: string): number => Array.from(value).length;
    const t = ArrayTracer.fromString(text.join(''));

    if (n === 0) {
      t.line(2).say('An empty text encodes to nothing at all.');
      t.auxiliary('encoding', 'map', { encoded: '(empty)', 'characters saved': 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        'Run-length encoding replaces each stretch of one repeated character with a count and ' +
          'the character. It is the simplest compression there is, and the first thing to ' +
          'understand about it is when it fails: a run of one becomes two characters, so text ' +
          'without repetition comes out longer than it went in.',
      )
      // Emitted, not merely armed: the first run arms its own step before anything has been
      // emitted, so the sentence that says when this scheme fails was discarded unread.
      .note('when it fails');

    let out = '';
    let i = 0;
    let longest = 0;
    const runsFound: number[] = [];
    // Highlights replace per style, so the runs already encoded have to be re-sent each time.
    const done: number[] = [];

    while (i < n) {
      let run = 1;
      while (i + run < n && text[i + run] === text[i]) run++;
      const character = text[i] ?? '';
      // The count goes in as decimal digits, so a run costs one character per digit of its
      // length plus the character itself: "12a" is three characters, not two.
      const written = `${String(run)}${character}`;
      // Code points, the unit everything else on this page is in: the text panel draws one cell
      // per code point and `n` counts them. `String#length` here put the two sides of the
      // saving in different units, so one astral character "encoded to 3 characters" beside an
      // encoding the same sentence printed with two in it.
      const cost = cpLength(written);
      out += written;
      runsFound.push(run);
      longest = Math.max(longest, run);

      t.line(5)
        .say(
          `The run starting at ${String(i)} is ${plural(run, 'copy', 'copies')} of ` +
            `'${character}'.`,
        )
        .highlight(
          Array.from({ length: run }, (_, k) => i + k),
          'compare',
        );
      for (let k = 0; k < run; k++) done.push(i + k);
      t.line(6)
        .say(
          `That is written "${written}": ${
            run === 1
              ? 'two characters where there was one, so this run costs more than it saves'
              : run === 2
                ? 'two characters where there were two, so this run breaks even'
                : `${plural(cost, 'character')} where there were ${String(run)}, a saving of ` +
                  `${plural(run - cost, 'character')}${
                    cost > 2 ? `: the count itself needs ${plural(cost - 1, 'digit')}` : ''
                  }`
          }. The encoding so far is "${out}".`,
        )
        .highlight([...done], 'visited');
      i += run;
    }

    const encoded = cpLength(out);
    const saved = n - encoded;

    t.line(9)
      .say(
        `"${text.join('')}" encodes to "${out}": ${plural(n, 'character')} becomes ` +
          `${plural(encoded, 'character')}, ${
            saved > 0
              ? `a saving of ${String(saved)}`
              : saved === 0
                ? 'exactly the same length'
                : `${plural(-saved, 'character')} longer`
          }. ${plural(runsFound.length, 'run')} in all, the longest ` +
          `${plural(longest, 'character')}. The encoding is reversible: reading a number then a ` +
          'character gives the original back exactly, which is what separates this from ' +
          'compression that throws information away.',
      )
      .highlight(
        Array.from({ length: n }, (_, k) => k),
        saved > 0 ? 'found' : 'error',
      );
    t.auxiliary('encoding', 'map', {
      text: text.join(''),
      encoded: out,
      runs: runsFound.length,
      'characters saved': saved,
    });
    return t.finish();
  },
});
