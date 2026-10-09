import { describe, expect, it } from 'vitest';
import { anagramCheck } from '@/algorithms/strings/anagramCheck';
import { runLengthEncoding } from '@/algorithms/strings/runLength';
import { compressInPlace, stringCompression } from '@/algorithms/strings/stringCompression';
import {
  generateRunsInput,
  generateWordPair,
  isAnagramBySorting,
  runLengthDecode,
} from '@/algorithms/strings/toolsInput';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const lastAux = (trace: Trace, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return result(snapshot.auxiliary[name]?.state);
};

describe('Anagram check', () => {
  it('agrees with sorting both words and comparing them', () => {
    for (const seed of SEEDS) {
      const input = generateWordPair(seed);
      const verdict = String(lastAux(anagramCheck.run(input), 'check').anagram);
      expect(verdict === 'yes', `seed ${String(seed)}: ${input.a} / ${input.b}`).toBe(
        isAnagramBySorting(input.a, input.b),
      );
    }
  });

  it('agrees on pairs chosen to catch a careless count', () => {
    const cases: [string, string, boolean][] = [
      ['listen', 'silent', true],
      ['', '', true],
      ['a', 'a', true],
      ['a', 'b', false],
      ['ab', 'aab', false],
      // Same letters, different multiplicities: a set-based check would call these anagrams.
      ['aab', 'abb', false],
      ['aabb', 'abab', true],
      ['abc', 'abcd', false],
    ];
    for (const [a, b, expected] of cases) {
      const verdict = String(lastAux(anagramCheck.run({ a, b }), 'check').anagram);
      expect(verdict === 'yes', `${a} / ${b}`).toBe(expected);
      expect(verdict === 'yes').toBe(isAnagramBySorting(a, b));
    }
  });

  it('settles different lengths without reading a letter', () => {
    // The cheap check comes first, and the page should say so by having read nothing.
    const stats = lastAux(anagramCheck.run({ a: 'abc', b: 'abcd' }), 'check');
    expect(String(stats.anagram)).toBe('no');
    expect(Number(stats['letters read'])).toBe(0);
    // When the lengths match, every letter of both words is read exactly once.
    const counted = lastAux(anagramCheck.run({ a: 'listen', b: 'silent' }), 'check');
    expect(Number(counted['letters read'])).toBe(12);
  });

  it('generates both verdicts, and mostly pairs the length check cannot settle', () => {
    // A near miss of a different length is settled before any counting, so most of the seeds have
    // to share a length or the page never demonstrates what it is for. One differing pair is
    // deliberate, to keep the shortcut reachable.
    const verdicts = new Set<boolean>();
    let sameLength = 0;
    let differing = 0;
    for (const seed of SEEDS) {
      const { a, b } = generateWordPair(seed);
      verdicts.add(isAnagramBySorting(a, b));
      if (a.length === b.length) sameLength++;
      else differing++;
    }
    expect(verdicts.size).toBe(2);
    expect(sameLength).toBeGreaterThan(SEEDS.length / 2);
    expect(differing).toBeGreaterThan(0);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateWordPair(seed);
      const a = anagramCheck.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(anagramCheck.run(input).events));
      expectValidLineReferences(anagramCheck, a);
    }
    for (const input of [
      { a: '', b: '' },
      { a: 'a', b: '' },
      { a: 'aaaa', b: 'aaaa' },
    ])
      expectValidLineReferences(anagramCheck, anagramCheck.run(input));
  });
});

describe('Run-length encoding', () => {
  it('produces an encoding that decodes back to the original', () => {
    // The only check that matters for a lossless encoder, and it is independent of how the page
    // builds the string: read the counts back and expand them.
    for (const seed of SEEDS) {
      const { text } = generateRunsInput(seed);
      const encoded = String(lastAux(runLengthEncoding.run({ text }), 'encoding').encoded);
      expect(runLengthDecode(encoded), `seed ${String(seed)}: ${text}`).toBe(text);
    }
    for (const text of ['aaabbbccccd', 'abcdefg', 'aaaaaaaaaaaa', 'a', 'ab', 'aabb'])
      expect(
        runLengthDecode(String(lastAux(runLengthEncoding.run({ text }), 'encoding').encoded)),
        text,
      ).toBe(text);
  });

  it('reports the saving honestly, including when there is none', () => {
    // The interesting property of this encoding is that it can make things worse, and a page that
    // only ever showed wins would be teaching the wrong lesson.
    const cases: [string, number][] = [
      ['aaabbbccccd', 11 - 8],
      ['abcdefg', 7 - 14],
      ['aabb', 0],
      ['aaaaaaaaaaaa', 12 - 3],
    ];
    for (const [text, saved] of cases) {
      const stats = lastAux(runLengthEncoding.run({ text }), 'encoding');
      expect(Number(stats['characters saved']), text).toBe(saved);
      expect(String(stats.encoded).length, text).toBe(text.length - saved);
    }
  });

  it('costs a run at the length of the string it actually writes', () => {
    // A run goes in as its count in decimal followed by the character, so "12a" is three
    // characters, not two. Calling every run two characters made the page contradict itself
    // inside one trace: the step claimed a saving of 10 where the closing sentence said 9.
    const step = runLengthEncoding
      .run({ text: 'aaaaaaaaaaaa' })
      .events.find((event) => event.line === 6)?.message;
    expect(step).toContain('That is written "12a": 3 characters where there were 12');
    expect(step).toContain('a saving of 9 characters');
    expect(step).not.toContain('two characters');
  });

  it('adds up: the per-run savings make the total the page closes with', () => {
    // The per-run sentence and the closing sentence are computed from different things, and the
    // only way a reader can trust either is if stepping through the runs lands on the total.
    const statedSaving = (message: string): number => {
      if (message.includes('breaks even')) return 0;
      // A run of one is written as two characters, so it costs exactly one.
      if (message.includes('costs more than it saves')) return -1;
      const match = /a saving of (\d+) character/.exec(message);
      expect(match, message).not.toBeNull();
      return Number(match?.[1] ?? NaN);
    };
    // Runs either side of ten, where the count stops fitting in one digit, up to the longest
    // run the input length allows.
    for (const text of [
      'aaabbbccccd',
      'aaaaaaaaa',
      'aaaaaaaaaa',
      'aaaaaaaaaaaa',
      'abcdefg',
      'aabb',
      'aaaaaaaaaaaaaaaaaaaa',
    ]) {
      const trace = runLengthEncoding.run({ text });
      const perRun = trace.events
        .filter((event) => event.line === 6)
        .map((event) => statedSaving(event.message ?? ''));
      expect(
        perRun.reduce((sum, saving) => sum + saving, 0),
        text,
      ).toBe(Number(lastAux(trace, 'encoding')['characters saved']));
    }
  });

  it('counts the runs it drew', () => {
    for (const seed of SEEDS) {
      const { text } = generateRunsInput(seed);
      const stats = lastAux(runLengthEncoding.run({ text }), 'encoding');
      expect(Number(stats.runs), `seed ${String(seed)}: ${text}`).toBe(
        (text.match(/(.)\1*/g) ?? []).length,
      );
    }
  });

  it('generates text that shows the encoding both winning and losing', () => {
    // Runs of one are where run-length encoding costs more than it saves, and long runs are where
    // it pays off. The seeds have to reach both, or the page only ever tells half the story.
    let withSingles = 0;
    let withLongRuns = 0;
    let expands = 0;
    for (const seed of SEEDS) {
      const { text } = generateRunsInput(seed);
      const lengths = (text.match(/(.)\1*/g) ?? []).map((run) => run.length);
      if (lengths.includes(1)) withSingles++;
      if (Math.max(...lengths) >= 3) withLongRuns++;
      const saved = Number(
        lastAux(runLengthEncoding.run({ text }), 'encoding')['characters saved'],
      );
      if (saved < 0) expands++;
    }
    expect(withSingles).toBeGreaterThan(SEEDS.length / 2);
    expect(withLongRuns).toBeGreaterThan(SEEDS.length / 2);
    expect(expands, 'no seed shows the encoding making things worse').toBeGreaterThan(0);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateRunsInput(seed);
      const a = runLengthEncoding.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(runLengthEncoding.run(input).events));
      expectValidLineReferences(runLengthEncoding, a);
    }
    for (const text of ['', 'a', 'ab', 'aa'])
      expectValidLineReferences(runLengthEncoding, runLengthEncoding.run({ text }));
  });
});

describe('In-place string compression', () => {
  /** The rule stated plainly: character, then the count only when the run repeats. */
  const reference = (text: string): string =>
    (text.match(/(.)\1*/g) ?? [])
      .map((run) => (run.length === 1 ? run[0] : `${run[0] ?? ''}${String(run.length)}`))
      .join('');

  it('writes the compressed form the rule describes', () => {
    for (const seed of SEEDS) {
      const { text } = generateRunsInput(seed);
      const stats = lastAux(stringCompression.run({ text }), 'compress');
      expect(String(stats.compressed), `seed ${String(seed)}: ${text}`).toBe(reference(text));
      expect(compressInPlace(Array.from(text))).toBe(reference(text));
    }
    for (const [text, expected] of [
      ['aabcccccaaa', 'a2bc5a3'],
      ['abc', 'abc'],
      ['aaaaaaaaaaaa', 'a12'],
      ['a', 'a'],
      ['aa', 'a2'],
    ] as const)
      expect(String(lastAux(stringCompression.run({ text }), 'compress').compressed), text).toBe(
        expected,
      );
  });

  it('never grows the input, which is what lets it be written in place', () => {
    // Run-length encoding can and does grow; this variant cannot, because a run of one is written
    // without a count. If that ever stopped holding, writing over the array would be unsafe.
    for (const seed of SEEDS) {
      const { text } = generateRunsInput(seed);
      const stats = lastAux(stringCompression.run({ text }), 'compress');
      expect(Number(stats.length), `seed ${String(seed)}: ${text}`).toBeLessThanOrEqual(
        text.length,
      );
    }
    for (const text of ['abcdefg', 'ab', 'a', 'abababab'])
      expect(Number(lastAux(stringCompression.run({ text }), 'compress').length), text).toBe(
        text.length,
      );
  });

  it('keeps the write pointer behind the read pointer at every step', () => {
    // The safety property of writing in place: if write ever passed read, the algorithm would be
    // overwriting characters it has not looked at yet.
    for (const seed of SEEDS) {
      const { text } = generateRunsInput(seed);
      const trace = stringCompression.run({ text });
      for (const snapshot of trace.snapshots) {
        const read = snapshot.pointers.read;
        const write = snapshot.pointers.write;
        if (read === undefined || write === undefined || read === null || write === null) continue;
        expect(write, `seed ${String(seed)}: ${text}`).toBeLessThanOrEqual(read);
      }
    }
  });

  it('leaves the compressed prefix drawn and the stale tail marked', () => {
    const text = 'aabcccccaaa';
    const trace = stringCompression.run({ text });
    const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const drawn = snapshot.elements.map((e) => String.fromCodePoint(e.value)).join('');
    const answer = reference(text);
    expect(drawn.slice(0, answer.length)).toBe(answer);
    const style = (name: string) =>
      new Set(snapshot.highlights.filter((h) => h.style === name).flatMap((h) => h.indices));
    // Every written cell marked, and every stale one greyed out — not just the last of each.
    expect([...style('found')].sort((a, b) => a - b)).toEqual(
      Array.from({ length: answer.length }, (_, i) => i),
    );
    expect([...style('muted')].sort((a, b) => a - b)).toEqual(
      Array.from({ length: text.length - answer.length }, (_, i) => answer.length + i),
    );
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateRunsInput(seed);
      const a = stringCompression.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(stringCompression.run(input).events));
      expectValidLineReferences(stringCompression, a);
    }
    for (const text of ['', 'a', 'ab', 'aa', 'aaaaaaaaaa'])
      expectValidLineReferences(stringCompression, stringCompression.run({ text }));
  });
});
