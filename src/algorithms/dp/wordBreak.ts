import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateWordBreak, textOf, wordSchema, wordsOf, type WordInput } from './intervalInput';

const source = `function wordBreak(s: string, dict: Set<string>): boolean {
  const ok = new Array(s.length + 1).fill(false);
  ok[0] = true;                            // the empty prefix is trivially cuttable
  for (let end = 1; end <= s.length; end++) {
    for (let start = 0; start < end; start++) {
      if (ok[start] && dict.has(s.slice(start, end))) {
        ok[end] = true;
        break;
      }
    }
  }
  return ok[s.length];
}
`;

export const wordBreak = defineAlgorithm({
  id: 'word-break',
  name: 'Word break',
  category: 'dp',
  structure: 'array',
  complexity: {
    time: { best: 'O(n²·L)', average: 'O(n²·L)', worst: 'O(n²·L)' },
    space: 'O(n)',
  },
  tags: ['1d-table', 'strings', 'dictionary', 'prefix'],
  source: { ts: source },
  inputSchema: wordSchema,
  generateInput: (seed) => generateWordBreak(seed),
  run(input: WordInput) {
    const text = textOf(input);
    const dict = new Set(wordsOf(input));
    const n = text.length;
    // The bars are the text itself, and a position is coloured once a prefix ending there can be
    // cut into dictionary words. The table lives one longer than the text, so index i on screen
    // stands for "the prefix of length i + 1".
    const t = ArrayTracer.fromString(text);
    const ok = Array.from({ length: n + 1 }, () => false);
    ok[0] = true;
    const good: number[] = [];
    // Where the word ending at each length starts, so the pieces can be reconstructed by walking
    // back. An earlier draft appended every word it ever matched, which produced a list that was
    // longer than the text and spelled something else: a word found at one length is only part of
    // the answer if the length it ends at is on the path back from the end.
    const from = Array.from({ length: n + 1 }, () => -1);
    const piecesTo = (end: number): string[] => {
      const out: string[] = [];
      for (let at = end; at > 0; at = from[at] ?? 0) out.unshift(text.slice(from[at] ?? 0, at));
      return out;
    };

    t.line(3)
      .say(
        `"${text}" against ${plural(dict.size, 'word')}: ${[...dict].join(', ')}. A prefix can ` +
          `be cut up if some dictionary word ends it and the prefix before that word can be cut ` +
          `up too. The empty prefix can, trivially, which is what starts the whole thing off.`,
      )
      // Emitted, not merely armed: the first question the table asks arms its own step before
      // anything has been emitted, so this opening was discarded unread.
      .note('what the table means');

    for (let end = 1; end <= n; end++) {
      let found: string | null = null;
      for (let start = 0; start < end && found === null; start++) {
        if (!ok[start]) continue;
        const piece = text.slice(start, end);
        t.line(6)
          .say(
            `Is "${piece}" a word, with everything before it already cuttable? ` +
              (dict.has(piece) ? 'Yes.' : 'No.'),
          )
          .highlight(
            Array.from({ length: end - start }, (_, k) => start + k),
            dict.has(piece) ? 'compare' : 'muted',
          );
        if (dict.has(piece)) found = piece;
      }
      ok[end] = found !== null;
      if (found !== null) {
        good.push(end - 1);
        from[end] = end - found.length;
        t.line(7)
          .say(
            `The first ${plural(end, 'character')} cut up as ` +
              `${piecesTo(end).join(' + ')}${end === n ? ', which is the whole text.' : '.'}`,
          )
          // Re-emitted whole: a highlight replaces its style's group, so listing only the newest
          // position would rub out every position marked before it.
          .highlight([...good], 'sorted');
      } else {
        t.line(4)
          .say(
            `Nothing ends the first ${plural(end, 'character')} that leaves a cuttable prefix ` +
              `behind, so that length is out. It can still be part of a longer word later.`,
          )
          .highlight([...good], 'sorted');
      }
      t.auxiliary('so far', 'map', {
        length: end,
        cuttable: ok[end] === true ? 'yes' : 'no',
        'lengths that work': good.length,
      });
    }

    const answer = ok[n] === true;
    const cut = answer ? piecesTo(n) : [];
    // The count branches the pronoun as well as the noun. One green prefix read as "1 shorter
    // prefix can be, and they are still green", and the text field reaches that count on its own:
    // "catx" and "sandx" both land on it.
    t.line(12)
      .say(
        answer
          ? `"${text}" splits as ${cut.join(' + ')}. Every prefix was priced once and reused, ` +
              `which is what stops this being the exponential search it looks like: without the ` +
              `table you would re-cut the same prefix on every path that reaches it.`
          : `"${text}" cannot be split: ` +
              (good.length === 0
                ? `no dictionary word even begins it, so every length came out false. `
                : good.length === 1
                  ? `one shorter prefix can be, and it is still green — but no dictionary ` +
                    `word carries it to the end. `
                  : `${good.length} shorter prefixes can be, and they are still green — but ` +
                    `no dictionary word carries any of them to the end. `) +
              `The table still priced each length once, which is what makes a dead end cheap to ` +
              `prove: without it you would re-cut the same prefix on every path that reaches it.`,
      )
      .highlight([], 'compare');
    // The probe groups are cleared before the answer is drawn. Left on, the last window tried
    // sits over the final frame in a third colour, competing with the thing the page is for.
    t.highlight([], 'muted');
    t.highlight([...good], 'sorted');
    if (answer) {
      // The last character of each chosen piece, in amber. `found` was the obvious style and the
      // wrong one: it is a second green over the green already marking every cuttable length, so
      // the two groups were drawn on top of each other and neither could be read.
      const ends: number[] = [];
      for (let at = 0, k = 0; k < cut.length; k++) {
        at += cut[k]?.length ?? 0;
        ends.push(at - 1);
      }
      t.highlight(ends, 'active');
    } else {
      t.highlight([n - 1], 'error');
    }
    t.auxiliary('result', 'map', {
      breakable: answer ? 'yes' : 'no',
      pieces: answer ? cut.join(' ') : 'none',
      'prefixes that work': good.length,
    });
    return t.finish();
  },
});
