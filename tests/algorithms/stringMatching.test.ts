import { describe, expect, it } from 'vitest';
import { boyerMoore, buildGoodSuffix } from '@/algorithms/strings/boyerMoore';
import { manacher, naiveExpansions } from '@/algorithms/strings/manacher';
import { zAlgorithm } from '@/algorithms/strings/zAlgorithm';
import { generatePatternInput, type PatternInput } from '@/algorithms/strings/input';
import { generatePalindromeInput, longestPalindrome } from '@/algorithms/strings/textInput';
import { codePoints } from '@/engine/tracer';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const lastAux = (trace: Trace, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return result(snapshot.auxiliary[name]?.state);
};

/** Every start position where the pattern sits, found by looking at all of them. */
function naiveMatches(text: string, pattern: string): number[] {
  const out: number[] = [];
  if (pattern.length === 0 || pattern.length > text.length) return out;
  for (let s = 0; s + pattern.length <= text.length; s++) {
    let ok = true;
    for (let j = 0; j < pattern.length && ok; j++) ok = text[s + j] === pattern[j];
    if (ok) out.push(s);
  }
  return out;
}

/**
 * Character comparisons the naive scan costs: every shift that fits, each one stopping at its
 * first mismatch. A page that prints this beside its own exactly counted comparisons has to have
 * counted it the same way, instead of multiplying out a product no scan could actually reach.
 */
function naiveCost(text: string, pattern: string): number {
  let count = 0;
  for (let s = 0; s + pattern.length <= text.length; s++)
    for (let j = 0; j < pattern.length; j++) {
      count++;
      if (text[s + j] !== pattern[j]) break;
    }
  return count;
}

/** Every sentence the page gives the reader, in order. */
const narration = (trace: Trace): string[] =>
  trace.events.map((event) => event.message).filter((text): text is string => text !== undefined);

const reported = (value: unknown): number[] =>
  String(value) === 'none'
    ? []
    : String(value)
        .split(',')
        .map((part) => Number(part.trim()));

/** The longest prefix of the whole string that starts again at each position, measured. */
function zByDefinition(s: string): number[] {
  return Array.from({ length: s.length }, (_, i) => {
    if (i === 0) return 0;
    let length = 0;
    while (i + length < s.length && s[length] === s[i + length]) length++;
    return length;
  });
}

/**
 * Character comparisons the displayed loop makes: one per evaluation of
 * `s[z[i]] === s[i + z[i]]`. The z values come from the definition, and the box the mirror
 * shortcut reads from follows from them, so each position starts at min(r - i, z[i - l]) inside
 * the box and at zero outside it, costs one comparison per character it then extends over, and
 * one more for the mismatch that stops it. Running out of string stops the loop too, and that
 * exit evaluates no character equality at all, so it costs nothing.
 */
function zComparisons(s: string): number {
  const z = zByDefinition(s);
  let count = 0;
  let l = 0;
  let r = 0;
  for (let i = 1; i < s.length; i++) {
    const reach = i + (z[i] ?? 0);
    count += (z[i] ?? 0) - (i < r ? Math.min(r - i, z[i - l] ?? 0) : 0);
    if (reach < s.length) count++;
    if (reach > r) {
      l = i;
      r = reach;
    }
  }
  return count;
}

/**
 * The strong good-suffix rule, read straight off its definition: the smallest shift of one or
 * more that leaves the pattern still agreeing with the suffix p[j+1..] that had already matched
 * wherever the two still overlap, and that does not put the same character back under the
 * mismatch it has just failed on. The last condition is what makes the rule the strong one: a
 * place the suffix could sit still does not count if moving there walks into the same failure.
 */
function strongShift(p: string, j: number): number {
  const m = p.length;
  // A shift of m always satisfies both conditions, nothing overlaps and nothing is left under
  // the mismatch, so the search always answers before running off the end.
  for (let s = 1; s < m; s++) {
    let agrees = true;
    for (let k = j + 1; k < m && agrees; k++) if (k - s >= 0 && p[k - s] !== p[k]) agrees = false;
    if (agrees && (j - s < 0 || p[j - s] !== p[j])) return s;
  }
  return m;
}

/** How many copies of the pattern's last character the pattern ends with. */
function trailingRun(p: string): number {
  let run = 1;
  while (run < p.length && p[p.length - 1 - run] === p[p.length - 1]) run++;
  return run;
}

/** Every shift at which the already matched suffix p[j+1..] sits again inside the pattern, whole. */
function reoccurrences(p: string, j: number): number[] {
  const out: number[] = [];
  for (let s = 1; s <= j + 1; s++) {
    let agrees = true;
    for (let k = j + 1; k < p.length && agrees; k++) if (p[k - s] !== p[k]) agrees = false;
    if (agrees) out.push(s);
  }
  return out;
}

/** The longest tail of the matched suffix p[j+1..] that the pattern also begins with. */
function prefixOverlap(p: string, j: number): number {
  for (let length = p.length - 1 - j; length > 0; length--)
    if (p.startsWith(p.slice(p.length - length))) return length;
  return 0;
}

/** Every pattern of length `m` over a three-letter alphabet. */
function patternsOfLength(m: number): string[] {
  const alphabet = 'abc';
  return Array.from({ length: alphabet.length ** m }, (_, code) =>
    Array.from(
      { length: m },
      (_, i) => alphabet[Math.floor(code / alphabet.length ** i) % alphabet.length] ?? 'a',
    ).join(''),
  );
}

/**
 * The good-suffix half of every sentence the page gives the reader, each paired with the mismatch
 * position it is about and the number of places it reports. The page marks that position itself —
 * the line 12 event highlights p[j] in the pattern panel as the character that failed — so the
 * sentence and the index it describes come out of the same event.
 */
function goodSuffixSites(input: PatternInput): { j: number; clause: string; shift: number }[] {
  const sites: { j: number; clause: string; shift: number }[] = [];
  for (const event of boyerMoore.run(input).events) {
    if (event.line !== 12 || event.type !== 'panels') continue;
    const message = event.message ?? '';
    const clause = /^Good suffix rule: (.*?)\. The larger of the two wins:/.exec(message)?.[1];
    let j: number | undefined;
    for (const one of event.events)
      if (one.name === 'pattern' && one.kind === 'array' && one.event.type === 'highlight')
        j = one.event.indices[0];
    const places = [...(clause ?? '').matchAll(/(\d+) places?/g)];
    expect(clause, message).toBeDefined();
    expect(j, message).toBeDefined();
    expect(places, message).toHaveLength(1);
    sites.push({ j: j ?? -1, clause: clause ?? '', shift: Number(places[0]?.[1]) });
  }
  return sites;
}

describe('Z-algorithm', () => {
  it('finds the same occurrences as looking at every position', () => {
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const found = reported(lastAux(zAlgorithm.run(input), 'search').matches);
      expect(found, `seed ${String(seed)}`).toEqual(naiveMatches(input.text, input.pattern));
    }
  });

  it('builds a Z array that says what it claims about the string', () => {
    // Read the drawn row back and check every entry against its definition: the longest prefix
    // of the whole string that starts again at that position, measured character by character.
    for (const seed of SEEDS.slice(0, 8)) {
      const input = generatePatternInput(seed);
      const trace = zAlgorithm.run(input);
      const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const s = snapshot.elements.map((e) => String.fromCodePoint(e.value)).join('');
      const z = snapshot.aux ?? [];
      expect(z).toHaveLength(s.length);
      for (let i = 1; i < s.length; i++) {
        let length = 0;
        while (i + length < s.length && s[length] === s[i + length]) length++;
        expect(z[i], `seed ${String(seed)} at ${String(i)}`).toBe(length);
      }
    }
  });

  it('separates the pattern from the text with a character neither one uses', () => {
    // Without that, a prefix match could run out of the pattern and into the text, and a
    // position would report a longer match than really occurs.
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const separator = String(lastAux(zAlgorithm.run(input), 'search').separator);
      expect(separator).toHaveLength(1);
      expect(`${input.text}${input.pattern}`.includes(separator), `seed ${String(seed)}`).toBe(
        false,
      );
    }
  });

  it('finds a separator even when the text has used every obvious candidate', () => {
    // The Text field takes any characters, so a text can contain all of the punctuation the page
    // would reach for first. Falling back to one of them anyway puts the separator inside the
    // text: z[i] then runs past the pattern's length at an occurrence the separator follows, the
    // z[i] = m test misses it, and the page silently drops a match while still telling the reader
    // that nothing can run across the join.
    const input = { text: '$|~@!ab#ab', pattern: 'ab' };
    const trace = zAlgorithm.run(input);
    const stats = lastAux(trace, 'search');
    const separator = String(stats.separator);
    expect(separator).toHaveLength(1);
    expect(`${input.text}${input.pattern}`.includes(separator)).toBe(false);

    expect(naiveMatches(input.text, input.pattern)).toEqual([5, 8]);
    expect(reported(stats.matches)).toEqual(naiveMatches(input.text, input.pattern));
    expect(narration(trace).at(-1)).toContain('text index 5, 8');
  });

  it('reads each character a bounded number of times', () => {
    // The claim is linearity. A page that restarted the comparison at every position would find
    // exactly the same matches, so the count is the only thing that separates them. Every
    // successful comparison pushes the box's right edge along and it never goes back, and each
    // position ends on one failure, so the total cannot pass twice the length.
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const stats = lastAux(zAlgorithm.run(input), 'search');
      const length = input.pattern.length + 1 + input.text.length;
      expect(Number(stats['character comparisons']), `seed ${String(seed)}`).toBeLessThanOrEqual(
        2 * length + 2,
      );
    }

    // A run of one repeated character is where dropping the mirror shortcut costs most: every
    // position would match all the way to the end, and the count would be quadratic. Random text
    // over a small alphabet hides that, because z[i] is small almost everywhere.
    const repetitive = { text: 'a'.repeat(28), pattern: 'aaaa' };
    const quadratic = (28 + 5) ** 2 / 4;
    expect(
      Number(lastAux(zAlgorithm.run(repetitive), 'search')['character comparisons']),
    ).toBeLessThan(quadratic);
  });

  it('counts the comparisons its own loop makes, and no others', () => {
    // The count sits beside the linearity claim, so it has to be the displayed loop's real cost:
    // one per evaluation of s[z[i]] === s[i + z[i]]. The loop's other exit is running out of
    // string, and that test reads no character, so charging it anyway inflates the figure at
    // exactly the positions whose match reaches the end of the combined string.
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const trace = zAlgorithm.run(input);
      const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const s = snapshot.elements.map((e) => String.fromCodePoint(e.value)).join('');
      expect(
        Number(lastAux(trace, 'search')['character comparisons']),
        `seed ${String(seed)}: ${s}`,
      ).toBe(zComparisons(s));
    }

    // Random text over two letters runs to the end of the string at a position or two; a run of
    // one repeated character does it at nearly every position, where a count that charges the
    // bounds exit is wrong by more than one.
    for (const input of [
      { text: 'a'.repeat(12), pattern: 'aaa' },
      { text: 'aaaa', pattern: 'aa' },
      { text: 'abcabd', pattern: 'abd' },
    ]) {
      const trace = zAlgorithm.run(input);
      const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const s = snapshot.elements.map((e) => String.fromCodePoint(e.value)).join('');
      const z = zByDefinition(s);
      // Otherwise the case the charge falls on is never reached and the check proves nothing.
      expect(z.filter((length, i) => i > 0 && i + length === s.length).length, s).toBeGreaterThan(
        0,
      );
      expect(Number(lastAux(trace, 'search')['character comparisons']), s).toBe(zComparisons(s));
    }
  });

  it('measures the naive scan it compares itself against rather than multiplying it out', () => {
    // The baseline shares a panel with an exact count, so the reader reads one against the other.
    // text.length * pattern.length is not a scan anyone could run: it charges the shifts that
    // hang off the end of the text, and a whole pattern's worth of reads at every shift that
    // mismatches on its first character. It can therefore sit above (n - m + 1) * m, the most the
    // naive scan can possibly cost, which is how far out of reach that product is.
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const baseline = Number(lastAux(zAlgorithm.run(input), 'search')['a naive scan would take']);
      expect(baseline, `seed ${String(seed)}: ${input.text} / ${input.pattern}`).toBe(
        naiveCost(input.text, input.pattern),
      );
      expect(baseline, `seed ${String(seed)}`).toBeLessThanOrEqual(
        (input.text.length - input.pattern.length + 1) * input.pattern.length,
      );
    }

    // A pattern that never matches costs one read per shift; one that always matches costs a full
    // pattern per shift. Both are well under the product, in opposite ways.
    for (const input of [
      { text: 'hello world', pattern: 'xyz' },
      { text: 'aaaaaa', pattern: 'aaa' },
    ]) {
      const baseline = Number(lastAux(zAlgorithm.run(input), 'search')['a naive scan would take']);
      expect(baseline, input.text).toBe(naiveCost(input.text, input.pattern));
      expect(baseline, input.text).toBeLessThan(input.text.length * input.pattern.length);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generatePatternInput(seed);
      const a = zAlgorithm.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(zAlgorithm.run(input).events));
      expectValidLineReferences(zAlgorithm, a);
    }
    // A pattern that does not occur, and one that occurs at the very end.
    for (const input of [
      { text: 'hello world', pattern: 'xyz' },
      { text: 'abcabd', pattern: 'abd' },
      { text: 'aaaa', pattern: 'aa' },
    ])
      expectValidLineReferences(zAlgorithm, zAlgorithm.run(input));
  });
});

describe('Boyer-Moore', () => {
  it('finds the same occurrences as looking at every position', () => {
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const found = reported(lastAux(boyerMoore.run(input), 'rules').matches);
      expect(found, `seed ${String(seed)}`).toEqual(naiveMatches(input.text, input.pattern));
    }
  });

  it('never shifts past an alignment that would have matched', () => {
    // This is the safety property, and the only one the match list cannot check on its own: a
    // shift rule that jumped too far would silently drop an occurrence.
    for (const seed of SEEDS) {
      const input = generatePatternInput(seed);
      const tried = new Set(reported(lastAux(boyerMoore.run(input), 'rules')['alignments at']));
      for (const match of naiveMatches(input.text, input.pattern))
        expect(tried.has(match), `seed ${String(seed)} skipped a match at ${String(match)}`).toBe(
          true,
        );
    }
  });

  it('leaves every occurrence marked, not only the last one', () => {
    // Highlights replace per style, so a page that marks the newest match without re-sending the
    // earlier ones ends up showing one occurrence when it found three.
    const input = { text: 'bbbababbabbba', pattern: 'bab' };
    const trace = boyerMoore.run(input);
    const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const panel = snapshot.panels.find((one) => one.name === 'text');
    const highlights = panel?.kind === 'array' ? panel.state.highlights : [];
    const marked = new Set(highlights.filter((h) => h.style === 'found').flatMap((h) => h.indices));
    const expected = new Set(
      naiveMatches(input.text, input.pattern).flatMap((s) => [s, s + 1, s + 2]),
    );
    expect(expected.size).toBeGreaterThan(3);
    expect([...marked].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));
  });

  it('skips alignments rather than trying them all', () => {
    // The point of the algorithm. Every alignment tried would mean it had degenerated into the
    // naive scan, which finds the same matches and teaches nothing.
    const skipping = SEEDS.filter((seed) => {
      const input = generatePatternInput(seed);
      const stats = lastAux(boyerMoore.run(input), 'rules');
      const [tried, total] = String(stats['alignments tried']).split(' of ').map(Number);
      return (tried ?? 0) < (total ?? 0);
    });
    expect(skipping.length).toBeGreaterThan(SEEDS.length / 2);

    // On the classic example the pattern's characters are all distinct and absent from most of
    // the text, so it should reach the end in a handful of alignments.
    const stats = lastAux(
      boyerMoore.run({ text: 'here is a simple example', pattern: 'example' }),
      'rules',
    );
    const [tried] = String(stats['alignments tried']).split(' of ').map(Number);
    expect(tried).toBeLessThan(8);
    expect(Number(stats['character comparisons'])).toBeLessThan('here is a simple example'.length);
  });

  it('reads fewer characters than the naive scan on most inputs, and on the classic ones', () => {
    // Boyer-Moore is not unconditionally cheaper — a two-letter alphabet with a repetitive
    // pattern is close to its worst case — so the honest claim is "usually, and clearly so when
    // the alphabet is wide", not "always".
    const cheaper = SEEDS.filter((seed) => {
      const input = generatePatternInput(seed);
      const stats = lastAux(boyerMoore.run(input), 'rules');
      return Number(stats['character comparisons']) < naiveCost(input.text, input.pattern);
    });
    expect(cheaper.length).toBeGreaterThan(SEEDS.length / 2);

    for (const [text, pattern] of [
      ['here is a simple example', 'example'],
      ['the quick brown fox', 'brown'],
      ['abracadabra', 'abra'],
    ] as const) {
      const stats = lastAux(boyerMoore.run({ text, pattern }), 'rules');
      expect(Number(stats['character comparisons']), text).toBeLessThan(naiveCost(text, pattern));
    }
  });

  it('builds the strong good-suffix table, not the weaker one that forgets the mismatch', () => {
    // The shifts the page prints come out of this table, and every sentence it wraps around one
    // describes the strong rule: a place counts only if the pattern still agrees with the suffix
    // that matched there and the character landing under the mismatch is not the one that just
    // failed. Recomputed from that definition over every short pattern on three letters, so a
    // table quietly weakened to the plain rule — which would make a looser sentence true again —
    // has nowhere to hide.
    let sites = 0;
    for (let m = 1; m <= 6; m++)
      for (const pattern of patternsOfLength(m)) {
        const gs = buildGoodSuffix(codePoints(pattern));
        // gs[m] is the mismatch on the pattern's very last character, where nothing has matched
        // yet. The rule still has that mismatch to use, and the answer is the length of the run
        // of the last character the pattern ends with, never a bare one.
        expect(gs[m], pattern).toBe(trailingRun(pattern));
        for (let j = 0; j < m; j++) {
          expect(gs[j + 1], `${pattern} mismatching at ${j}`).toBe(strongShift(pattern, j));
          sites++;
        }
      }
    expect(sites).toBeGreaterThan(6000);
  });

  it('explains each good-suffix shift by the thing the rule actually used', () => {
    // One number, four different reasons the strong rule can produce it, and the sentence has to
    // name the right one. Which reason applies is arithmetic the test redoes from the definition:
    // whether the matched suffix really does sit again inside the pattern at a place that avoids
    // the same mismatch, or only a tail of it starts the pattern, or neither.
    const reached = { run: 0, refits: 0, prefix: 0, clear: 0, skipped: 0 };
    const inputs: PatternInput[] = [
      ...[1, 4, 9].map(generatePatternInput),
      // Seeds 1, 4 and 9 between them reach the trailing-run, refits and slides-clear cases.
      // Neither the case where only a prefix of the pattern survives nor the one where the
      // strong rule steps over a nearer copy of the suffix is reachable from any seed, so both
      // come from fixed inputs: the page's own default, and a pattern built for it.
      { text: 'here is a simple example', pattern: 'example' },
      { text: 'aaaabb', pattern: 'aaabab' },
      { text: 'xxbba', pattern: 'ababa' },
    ];
    for (const input of inputs)
      for (const { j, clause, shift } of goodSuffixSites(input)) {
        const p = input.pattern;
        const m = p.length;
        const where = `${input.text} / ${p} at ${j}: ${clause}`;
        const strong = strongShift(p, j);
        expect(shift, where).toBe(strong);

        if (j === m - 1) {
          reached.run++;
          // Nothing had matched, but the rule is not empty-handed: the text here is known not to
          // be the pattern's last character, so no copy of it in the trailing run can sit here
          // either, and that run is where the number comes from. A sentence that says the rule
          // has nothing to work with contradicts the number printed beside it.
          expect(shift, where).toBe(trailingRun(p));
          expect(clause, where).not.toMatch(/nothing to work with/);
          if (shift > 1) expect(clause, where).toContain(`'${p[m - 1]}'`);
          continue;
        }

        if (strong <= j + 1) {
          reached.refits++;
          // Here the suffix genuinely does sit again this far along, and no nearer place avoids
          // the mismatch, so the sentence may say so — with the qualifier, because without it
          // the claim is about the plain rule and not the one the table implements.
          expect(reoccurrences(p, j), where).toContain(shift);
          expect(clause, where).toContain('the next place that suffix could sit');
          expect(clause, where).toContain('without walking into the same mismatch');
          continue;
        }

        // Past j + 1 the matched suffix is not in the alignment at all, so the shift cannot be
        // the next place that suffix could sit. What lines up instead is a tail of the match
        // that the pattern also begins with, and the shift is exactly the pattern sliding until
        // the longest such tail reaches it — the whole way past the match when there is none.
        expect(clause, where).not.toMatch(/the next place that suffix could sit/);
        const overlap = prefixOverlap(p, j);
        expect(strong, where).toBe(m - overlap);
        if (overlap === 0) {
          reached.clear++;
          expect(clause, where).toContain('slides clear');
        } else {
          reached.prefix++;
          expect(clause, where).toContain('its own opening lines up with the end of what matched');
        }
        if (reoccurrences(p, j).length > 0) {
          reached.skipped++;
          // The suffix is on screen twice and the pattern still jumps past both copies, because
          // each one would put the failed character back under the mismatch. "Does not fit
          // anywhere else in the pattern" full stop is false at such a site: pattern 'ababa'
          // mismatching at 2 shows 'ba' at index 1 and shifts 4 anyway.
          expect(clause, where).not.toMatch(/fit anywhere else in the pattern[,.]/);
        }
      }

    for (const [name, count] of Object.entries(reached))
      // A case no input reaches is a case the loop above proves nothing about.
      expect(count, `the ${name} case is never reached`).toBeGreaterThan(0);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generatePatternInput(seed);
      const a = boyerMoore.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(boyerMoore.run(input).events));
      expectValidLineReferences(boyerMoore, a);
    }
    for (const input of [
      { text: 'hello world', pattern: 'xyz' },
      { text: 'aaaaaa', pattern: 'aaa' },
      { text: 'ab', pattern: 'abcdefgh' },
      { text: '', pattern: 'a' },
    ])
      expectValidLineReferences(boyerMoore, boyerMoore.run(input));
  });
});

describe("Manacher's algorithm", () => {
  it('finds a palindrome as long as the best one an exhaustive expansion finds', () => {
    for (const seed of SEEDS) {
      const input = generatePalindromeInput(seed, 16);
      const answer = String(lastAux(manacher.run(input), 'result')['longest palindrome']);
      const expected = longestPalindrome(input.text);
      expect(answer.length, `seed ${String(seed)}: ${input.text}`).toBe(expected.length);
      // Ties are allowed, but the answer has to be a real palindrome that occurs in the text.
      expect(input.text.includes(answer)).toBe(true);
      expect(Array.from(answer).reverse().join('')).toBe(answer);
    }
  });

  it('agrees on strings chosen to break a careless implementation', () => {
    const cases: [string, string][] = [
      ['abba', 'abba'],
      ['aaaa', 'aaaa'],
      ['abcde', 'a'],
      ['a', 'a'],
      ['ab', 'a'],
      ['forgeeksskeeg', 'geeksskeeg'],
      ['abacabadabacaba', 'abacabadabacaba'],
      ['banana', 'anana'],
    ];
    for (const [text, expected] of cases) {
      const answer = String(lastAux(manacher.run({ text }), 'result')['longest palindrome']);
      expect(answer.length, text).toBe(expected.length);
      expect(Array.from(answer).reverse().join(''), text).toBe(answer);
    }
  });

  it('does less work than expanding around every centre', () => {
    // The answer alone cannot tell the two apart: the quadratic method finds exactly the same
    // palindrome. What separates them is how many characters get read, so that is the claim.
    for (const seed of SEEDS) {
      const input = generatePalindromeInput(seed, 16);
      const stats = lastAux(manacher.run(input), 'result');
      const linear = Number(stats['character comparisons']);
      expect(Number(stats['expanding around every centre'])).toBe(
        naiveExpansions(Array.from(input.text)),
      );
      // Each successful comparison pushes the right edge along and it never goes back, so the
      // successful ones are bounded by the transformed length; one failure ends each centre.
      expect(linear, `seed ${String(seed)}: ${input.text}`).toBeLessThanOrEqual(
        4 * input.text.length + 3,
      );
    }
  });

  it('separates the characters with one the text does not use', () => {
    for (const seed of SEEDS) {
      const input = generatePalindromeInput(seed, 16);
      const trace = manacher.run(input);
      const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const drawn = snapshot.elements.map((e) => String.fromCodePoint(e.value)).join('');
      expect(drawn).toHaveLength(2 * input.text.length + 1);
      const gap = drawn[0] ?? '';
      expect(input.text.includes(gap), `seed ${String(seed)}`).toBe(false);
      // Stripping the separators must give the original text back, unchanged.
      expect(drawn.split(gap).join('')).toBe(input.text);
    }
  });

  it('generates strings whose answer is neither everything nor one character', () => {
    for (const seed of SEEDS) {
      const { text } = generatePalindromeInput(seed, 16);
      const best = longestPalindrome(text);
      expect(best.length, `seed ${String(seed)}: ${text}`).toBeGreaterThanOrEqual(3);
      expect(best.length).toBeLessThan(text.length);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generatePalindromeInput(seed, 16);
      const a = manacher.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(manacher.run(input).events));
      expectValidLineReferences(manacher, a);
    }
    for (const text of ['', 'a', 'aa', 'abcde', 'aaaaaaaa'])
      expectValidLineReferences(manacher, manacher.run({ text }));
  });
});
