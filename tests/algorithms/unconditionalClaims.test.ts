import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { convexHullTrick } from '@/algorithms/dp/convexHullTrick';
import { digitDp } from '@/algorithms/dp/digitDp';
import { eggDrop } from '@/algorithms/dp/eggDrop';
import { lisPatience } from '@/algorithms/dp/lisPatience';
import { shortestCommonSupersequence } from '@/algorithms/dp/shortestCommonSupersequence';
import { wordBreak } from '@/algorithms/dp/wordBreak';
import { generateDigit } from '@/algorithms/dp/digitInput';
import { generateValues } from '@/algorithms/dp/input';
import {
  DICTIONARY,
  generateWordBreak,
  referenceBreakable,
  referenceDrops,
} from '@/algorithms/dp/intervalInput';
import { generateHull, generateMerge, referenceMerge } from '@/algorithms/dp/optimisationInput';
import { generateMergePair } from '@/algorithms/dp/stringDpInput';
import { explainerFor } from '@content/index';
import type { CellValue, GridSnapshot, HighlightStyle, Trace, TracedKind } from '@/engine/trace';

/**
 * Sentences that were true of one shape of the run and printed over every other shape.
 *
 * None of these pages computes a wrong answer: the drops, the counts, the merges and the pile
 * lengths are all what an independent reference gives, and the tests that already cover them say
 * so. What was wrong is a clause stated flatly about behaviour the panel varies — a closing line
 * crediting a second egg on a page set to one egg, a row promised every number in range while the
 * cap had thrown most of them away, a first query said to resume where the last one left off when
 * there had been no last one, a merge the reader was told to recover by deleting the other
 * string's characters when the shared ones serve both, and a write narrated as an improvement
 * when the value was already sitting there. One clause was unconditional in the other direction:
 * a greedy cut said to fail on a page where greedy succeeds on every text it can reach.
 *
 * Each test derives what the sentence rests on — from the trace the page emits, or from a second
 * implementation written straight from the definition — and then asks whether the sentence
 * matches it in both directions. A page that deletes the clause for every input has to fail as
 * surely as one that prints it for every input, or the pin only measures how cautious the wording
 * is.
 *
 * Two of the sentences stood twice: once in the step card and once in the markdown explainer the
 * same page renders beside the animation, where deleting the first left the second asserting it
 * verbatim. Those two are read off `content/` here and checked against the same computation as
 * the narration, so a reader cannot be told one thing by the canvas and the other by the panel.
 */

const lastOf = <K extends TracedKind>(trace: Trace<K>): Trace<K>['initial'] =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const aux = (
  state: { auxiliary: Record<string, { state: unknown } | undefined> },
  name: string,
): Record<string, unknown> => (state.auxiliary[name]?.state ?? {}) as Record<string, unknown>;

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

/** A grid row with the blanks read as zero, so a never-written cell compares as the count it is. */
const rowCounts = (snapshot: GridSnapshot, row: number): number[] =>
  (snapshot.cells[row] ?? []).map((cell: CellValue) => (cell === null ? 0 : Number(cell)));

/**
 * The style one cell is drawn in, resolved the way `GridRenderer` resolves it: the groups are
 * walked in order and a later one overwrites an earlier one, so the colour a reader sees is the
 * last group the cell appears in, not the first.
 */
const styleAt = (snapshot: GridSnapshot, row: number, col: number): HighlightStyle | null => {
  let style: HighlightStyle | null = null;
  for (const group of snapshot.highlights)
    for (const cell of group.cells) if (cell[0] === row && cell[1] === col) style = group.style;
  return style;
};

/* ------------------------------------------------------------------ egg drop */

/**
 * The fewest drops any number of eggs can need: a drop answers break or hold, so d of them tell
 * apart at most 2^d outcomes, and the breaking point has floors + 1 places to sit. Counted here
 * rather than taken from a logarithm, so a float that lands a hair under an integer cannot move
 * the bound by one.
 */
const informationBound = (floors: number): number => {
  let d = 0;
  while (2 ** d < floors + 1) d += 1;
  return d;
};

describe('Egg drop: the gap it says is there', () => {
  it('does not credit a second egg to a one-egg run', () => {
    // dp[1][k] = k, so with one egg the answer is the floor count and there is no saving to
    // describe. The sentence printed here spoke of a second egg and of an answer between log and
    // linear at every egg count the panel offers, this one included.
    for (let floors = 2; floors <= 12; floors++) {
      const trace = eggDrop.run({ eggs: 1, floors });
      const label = `1 egg, ${floors} floors`;
      expect(aux(lastOf(trace), 'result').drops, label).toBe(referenceDrops(1, floors));
      expect(aux(lastOf(trace), 'result').drops, label).toBe(floors);
      const closing = messages(trace).at(-1) ?? '';
      expect(closing, label).not.toMatch(/second egg/);
      expect(closing, label).not.toMatch(/square root/);
    }
  });

  it('names the bound it cannot beat, and claims a gap only where the grid shows one', () => {
    let reached = 0;
    let above = 0;
    for (let eggs = 2; eggs <= 4; eggs++) {
      for (let floors = 2; floors <= 12; floors++) {
        const trace = eggDrop.run({ eggs, floors });
        const label = `${eggs} eggs, ${floors} floors`;
        const drops = aux(lastOf(trace), 'result').drops;
        const bound = informationBound(floors);
        expect(drops, label).toBe(referenceDrops(eggs, floors));
        expect(Number(drops), `${label}: no strategy beats the information bound`).toBeGreaterThan(
          bound - 1,
        );
        const closing = messages(trace).at(-1) ?? '';
        // The figure the sentence declares, against the bound counted above.
        const stated = /fewer than (\d+) drops?/.exec(closing);
        expect(stated, `${label}: the closing sentence names no bound`).not.toBeNull();
        expect(Number(stated?.[1]), label).toBe(bound);
        // The square-root framing belongs to two eggs, and only where the answer really is above
        // the bound. Everywhere else the grid shows the binary-search count itself.
        expect(closing.includes('square root'), label).toBe(eggs === 2 && Number(drops) > bound);
        if (Number(drops) === bound) reached += 1;
        else above += 1;
      }
    }
    // Both arms are on screen somewhere in the panel's range, so neither is pinned by vacuity.
    expect(reached, 'no (eggs, floors) reaches the bound').toBeGreaterThan(0);
    expect(above, 'no (eggs, floors) sits above the bound').toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------ digit DP */

/** Digits added up, from the string rather than from the page's own helper. */
const sumOfDigits = (x: number): number =>
  Array.from(String(x), (c) => Number(c)).reduce((a, b) => a + b, 0);

describe('Digit DP: what the bottom row holds', () => {
  it('promises the row the numbers it holds, not the numbers in range', () => {
    const inputs = [
      ...Array.from({ length: 5 }, (_, seed) => generateDigit(seed)),
      // The corner where the cap excludes nothing: here the row really is every number in range,
      // and the sentence has to stay true of it.
      { bound: 10, maxSum: 13 },
    ];
    let withDrops = 0;
    for (const input of inputs) {
      const label = `bound ${input.bound}, cap ${input.maxSum}`;
      const trace = digitDp.run(input);
      const last = lastOf(trace);
      // What the bottom row must hold, counted one number at a time: the numbers from 0 to N
      // whose digit sum is inside the cap, bucketed by that sum.
      const want = Array.from({ length: input.maxSum + 1 }, () => 0);
      for (let x = 0; x <= input.bound; x++) {
        const s = sumOfDigits(x);
        if (s <= input.maxSum) want[s] = (want[s] ?? 0) + 1;
      }
      expect(rowCounts(last, String(input.bound).length), label).toEqual(want);
      const held = want.reduce((a, b) => a + b, 0);
      expect(aux(last, 'result').answer, label).toBe(held);
      const dropped = Number(aux(last, 'result').dropped);
      expect(held, `${label}: the row cannot hold more than N + 1`).toBeLessThan(input.bound + 2);
      // Where anything was dropped the row is strictly smaller than the range, which is what
      // makes "every number in range" impossible to say about it.
      if (dropped > 0) {
        withDrops += 1;
        expect(held, label).toBeLessThan(input.bound + 1);
      } else {
        expect(held, label).toBe(input.bound + 1);
      }
      const opening = messages(trace)[0] ?? '';
      expect(opening, label).not.toMatch(/every number in range/);
      // Both constraints stay named, so the same slip cannot come back the other way round as a
      // row of every prefix inside the cap, bound or no bound.
      expect(opening, label).toContain(`from 0 to ${String(input.bound)}`);
      expect(opening, label).toMatch(/cap/);
    }
    expect(withDrops, 'no generated input drops anything').toBeGreaterThan(0);
  });
});

/* -------------------------------------------------------- convex hull trick */

describe('Convex hull trick: the query before the first one', () => {
  it('does not resume a walk that has not started', () => {
    for (let seed = 0; seed < 4; seed++) {
      const label = `seed ${seed}`;
      const trace = convexHullTrick.run(generateHull(seed));
      const queries: number[] = [];
      const walks: number[] = [];
      trace.events.forEach((event, i) => {
        if (event.message?.startsWith('Query at x = ') === true) queries.push(i);
        // Line 6 of the displayed listing is the pointer's while loop: one event per step along
        // the hull.
        if (event.line === 6) walks.push(i);
      });
      expect(queries.length, `${label}: no query steps`).toBeGreaterThan(1);
      const first = queries[0] ?? 0;
      // Nothing to step to: the hull is seeded with one line, so no walk happens before the
      // first query and exactly one line has been evaluated once it is answered.
      expect(
        walks.filter((i) => i < first),
        `${label}: a walk before the first query`,
      ).toEqual([]);
      const afterFirst = trace.snapshots[first] ?? trace.initial;
      const evaluated = afterFirst.cells.flat().filter((cell) => cell !== null).length;
      expect(evaluated, `${label}: lines evaluated by the end of the first query`).toBe(1);
      const firstMessage = trace.events[first]?.message ?? '';
      expect(firstMessage, label).not.toMatch(/the last query/);
      expect(firstMessage, label).not.toMatch(/left off/);
      expect(firstMessage, label).toMatch(/one line/);
      // And the later queries do resume, so rewriting every query into the first one's wording
      // fails here.
      const second = queries[1] ?? 0;
      expect(trace.events[second]?.message ?? '', label).toMatch(/left off/);
    }
  });
});

/* ---------------------------------------- shortest common supersequence */

const isSubsequence = (small: string, big: string): boolean => {
  let at = 0;
  for (const c of big) if (at < small.length && small[at] === c) at += 1;
  return at === small.length;
};

/** Deleting one string's characters from another, left to right: the operation the page named. */
const deleteCharacters = (from: string, remove: string): string => {
  let rest = from;
  for (const c of remove) {
    const at = rest.indexOf(c);
    if (at >= 0) rest = rest.slice(0, at) + rest.slice(at + 1);
  }
  return rest;
};

/** Longest common subsequence length, straight from the recurrence. */
const lcsLength = (a: string, b: string): number => {
  const dp = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const row = dp[i];
      if (!row) continue;
      row[j] =
        a[i - 1] === b[j - 1]
          ? (dp[i - 1]?.[j - 1] ?? 0) + 1
          : Math.max(dp[i - 1]?.[j] ?? 0, dp[i]?.[j - 1] ?? 0);
    }
  return dp[a.length]?.[b.length] ?? 0;
};

describe('Shortest common supersequence: what survives a deletion', () => {
  it('claims the subsequence property it has, not the deletion it does not', () => {
    const pairs: [string, string][] = [
      // The panel's own default, which is also what the generator opens with.
      ['abac', 'cab'],
      ...Array.from({ length: 5 }, (_, seed) => {
        const pair = generateMergePair(seed);
        return [pair.a, pair.b] as [string, string];
      }),
    ];
    let overlapping = 0;
    for (const [a, b] of pairs) {
      const label = `"${a}" and "${b}"`;
      const trace = shortestCommonSupersequence.run({ a, b });
      const result = aux(lastOf(trace), 'result');
      const out = String(result.supersequence);
      const shared = lcsLength(a, b);
      expect(result.lcsLength, label).toBe(shared);
      expect(out.length, label).toBe(a.length + b.length - shared);
      // The property the walk back does give.
      expect(isSubsequence(a, out), `${label}: a is a subsequence of ${out}`).toBe(true);
      expect(isSubsequence(b, out), `${label}: b is a subsequence of ${out}`).toBe(true);
      const closing = messages(trace).at(-1) ?? '';
      if (shared > 0) {
        // A shared character is written once and belongs to both, so deleting b's characters
        // takes some of a's with them. This is the claim the page used to make.
        overlapping += 1;
        expect(deleteCharacters(out, b), label).not.toBe(a);
        expect(closing, label).not.toMatch(/Delete/);
      }
      // Both strings still have to be named as subsequences, so dropping the sentence fails.
      expect(closing, label).toContain(`"${a}"`);
      expect(closing, label).toContain(`"${b}"`);
      expect(closing, label).toMatch(/subsequences of it/);
    }
    expect(overlapping, 'no pair shares a character').toBeGreaterThan(0);
  });
});

/* ------------------------------------------------- longest increasing subsequence */

/**
 * Where each value lands and what the write does there, from the definition rather than from the
 * page: the lower bound over the tails built so far, then the three things the write can be.
 */
const placements = (
  values: readonly number[],
): { col: number; kind: 'append' | 'same' | 'lower' }[] => {
  const tails: number[] = [];
  return values.map((x) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((tails[mid] ?? 0) < x) lo = mid + 1;
      else hi = mid;
    }
    const kind = lo === tails.length ? 'append' : tails[lo] === x ? 'same' : 'lower';
    tails[lo] = x;
    return { col: lo, kind };
  });
};

describe('Patience sorting: the write that changed nothing', () => {
  it('calls a write an improvement only when the tails row moves', () => {
    const inputs = [
      ...Array.from({ length: 12 }, (_, seed) => generateValues(seed, 10, [1, 30])),
      // Two 3s in a row: the second lands on the value already there.
      { values: [5, 3, 3, 7] },
    ];
    let changed = 0;
    let unchanged = 0;
    for (const input of inputs) {
      const trace = lisPatience.run(input);
      trace.events.forEach((event, i) => {
        // Line 9 of the displayed listing is `tails[lo] = x`: one event per value placed.
        if (event.line !== 9 || event.message === undefined) return;
        const before = rowCounts(trace.snapshots[i - 1] ?? trace.initial, 1);
        const after = rowCounts(trace.snapshots[i] ?? trace.initial, 1);
        const moved = JSON.stringify(before) !== JSON.stringify(after);
        const label = `${JSON.stringify(input.values)} step ${i}: "${event.message}"`;
        expect(event.message.includes('can now end lower'), label).toBe(
          moved && !event.message.includes('start a new pile'),
        );
        if (moved) changed += 1;
        else {
          unchanged += 1;
          expect(event.message, label).not.toMatch(/replaces/);
        }
      });
    }
    // Both kinds are in the corpus: duplicates are generated, and most writes still improve.
    expect(unchanged, 'no run writes a value that was already there').toBeGreaterThan(0);
    expect(changed, 'no run writes a value that moves the row').toBeGreaterThan(0);

    // The same claim stood in the explainer the page renders beside the canvas, where it was
    // unqualified: the overwrite was said to tighten the length, full stop.
    const overwrite = /otherwise it ([^.]+)\./.exec(explainerFor('lis-patience') ?? '')?.[1] ?? '';
    expect(overwrite, 'the explainer no longer describes the overwrite').not.toBe('');
    expect(overwrite, 'the explainer says the overwrite tightens, with no condition').toMatch(
      /unless|when|where|except/,
    );
  });

  it('paints the written cell amber only where it displaced something', () => {
    const inputs = [
      ...Array.from({ length: 12 }, (_, seed) => generateValues(seed, 10, [1, 30])),
      { values: [5, 3, 3, 7] },
    ];
    const seen = { append: 0, same: 0, lower: 0 };
    for (const input of inputs) {
      const trace = lisPatience.run(input);
      const writes = trace.events.flatMap((event, i) =>
        event.line === 9 && event.message !== undefined ? [i] : [],
      );
      // The step band carries the last message forward, so a sentence is on screen from its own
      // event until the next event that says something else.
      const spoken = trace.events.flatMap((event, i) => (event.message === undefined ? [] : [i]));
      const want = placements(input.values);
      expect(writes.length, JSON.stringify(input.values)).toBe(want.length);
      writes.forEach((at, k) => {
        const place = want[k];
        if (place === undefined) return;
        const message = trace.events[at]?.message ?? '';
        const label = `${JSON.stringify(input.values)} write ${k}: "${message}"`;
        // The narration first, so the colour is checked against the arm the page itself took.
        const said = message.includes('start a new pile')
          ? 'append'
          : message.includes('is already')
            ? 'same'
            : 'lower';
        expect(said, label).toBe(place.kind);
        seen[place.kind] += 1;
        // Every frame this sentence is the one on screen for, so the colouring calls that follow
        // the write are read beside it.
        const until = spoken.find((i) => i > at) ?? trace.events.length;
        const styles = new Set<HighlightStyle | null>();
        for (let i = at; i < until; i++)
          styles.add(styleAt(trace.snapshots[i] ?? trace.initial, 1, place.col));
        expect(styles.has('swap'), `${label}: amber on the cell`).toBe(place.kind === 'lower');
        // And the frames the sentence owns end with the colour the whole tails prefix carries.
        expect(styleAt(trace.snapshots[until - 1] ?? trace.initial, 1, place.col), label).toBe(
          'sorted',
        );
      });
    }
    // All three arms are in the corpus, so none of the three expectations is pinned by vacuity.
    expect(seen.append, 'no run appends').toBeGreaterThan(0);
    expect(seen.same, 'no run writes a value that was already there').toBeGreaterThan(0);
    expect(seen.lower, 'no run displaces a tail').toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------ word break */

/** Longest word first at every step, which is the cut the page said the table sees around. */
const greedyCut = (text: string, dict: ReadonlySet<string>): boolean => {
  let at = 0;
  while (at < text.length) {
    let took = 0;
    for (let end = text.length; end > at; end--)
      if (dict.has(text.slice(at, end))) {
        took = end - at;
        break;
      }
    if (took === 0) return false;
    at += took;
  }
  return true;
};

describe('Word break: the prefixes it says are green', () => {
  const words = DICTIONARY.join(',');
  const shorterPrefixesThatWork = (text: string): number => {
    let count = 0;
    for (let end = 1; end < text.length; end++)
      if (referenceBreakable(text.slice(0, end), DICTIONARY)) count += 1;
    return count;
  };

  it('counts the prefixes that worked before saying any did', () => {
    // Nothing in the dictionary begins either text, so every length came out false and the table
    // is all false — which is what the page used to deny in this very branch.
    for (const text of ['xyz', 'bb']) {
      expect(shorterPrefixesThatWork(text), text).toBe(0);
      expect(
        DICTIONARY.some((w) => text.startsWith(w)),
        `${text}: a dictionary word begins it after all`,
      ).toBe(false);
      const trace = wordBreak.run({ text, words });
      const result = aux(lastOf(trace), 'result');
      expect(result.breakable, text).toBe('no');
      expect(result['prefixes that work'], text).toBe(0);
      const closing = messages(trace).at(-1) ?? '';
      expect(closing, text).not.toMatch(/not\s+all false/);
      expect(closing, text).toMatch(/no dictionary word even begins it/);
    }

    // And where shorter prefixes did work the page still says how many, so a fix that drops the
    // clause for every text fails here.
    const unbreakable = generateWordBreak(1);
    const text = unbreakable.text;
    const want = shorterPrefixesThatWork(text);
    expect(want, `${text}: nothing shorter works`).toBeGreaterThan(1);
    const closing = messages(wordBreak.run(unbreakable)).at(-1) ?? '';
    const stated = /(\d+) shorter prefix/.exec(closing);
    expect(stated, `${text}: the closing sentence names no count`).not.toBeNull();
    expect(Number(stated?.[1]), text).toBe(want);
    expect(closing, text).toContain('they are still green');
  });

  it('counts one prefix in the singular, pronoun and all', () => {
    // Exactly one green prefix. The count is not a seed away: the text field is free, and three
    // of the texts tried by hand land on it.
    for (const text of ['catx', 'sandx', 'sandogcat']) {
      expect(shorterPrefixesThatWork(text), text).toBe(1);
      const trace = wordBreak.run({ text, words });
      expect(aux(lastOf(trace), 'result')['prefixes that work'], text).toBe(1);
      const closing = messages(trace).at(-1) ?? '';
      expect(closing, text).toContain('one shorter prefix can be, and it is still green');
      expect(closing, text).toContain('carries it to the end');
      expect(closing, text).not.toMatch(/\bthey\b|\bthem\b|\bprefixes\b/);
    }
  });

  it('does not say a greedy cut fails on texts where it succeeds', () => {
    const dict = new Set(DICTIONARY);
    for (let seed = 0; seed < 4; seed++) {
      const input = generateWordBreak(seed);
      const table = referenceBreakable(input.text, DICTIONARY);
      // Longest-first gets every text this page can reach that the table gets, so the dead end
      // the page described is nowhere on it.
      expect(greedyCut(input.text, dict), `${input.text}: greedy against the table`).toBe(table);
      expect(messages(wordBreak.run(input)).join(' '), input.text).not.toMatch(/greedy/i);
    }
  });

  it('pins the explainer to a dictionary that does show the dead end', () => {
    // The clause the step card dropped stood on in the explainer beside it, about this page's own
    // dictionary, where longest-first and the table agree on every text above. It now names a
    // dictionary instead, and the dictionary field is free, so the claim is the reader's to check
    // — which means it has to hold.
    const learn = explainerFor('word-break') ?? '';
    expect(learn, 'the explainer still calls the table not all false').not.toMatch(
      /not\s+all false/,
    );
    const example = /`([a-z, ]+)` in the dictionary, greedy takes "[a-z]+" out of "([a-z]+)"/.exec(
      learn,
    );
    expect(example, 'the explainer names no dictionary for the dead end').not.toBeNull();
    const named = (example?.[1] ?? '').split(',').map((w) => w.trim());
    const text = example?.[2] ?? '';
    expect(named.length, 'the dictionary is empty').toBeGreaterThan(0);
    // Greedy loses and the table wins: both halves, or the sentence is only half true.
    expect(greedyCut(text, new Set(named)), `${text}: greedy cuts it after all`).toBe(false);
    expect(referenceBreakable(text, named), `${text}: the table cannot cut it either`).toBe(true);
    const result = aux(lastOf(wordBreak.run({ text, words: named.join(',') })), 'result');
    expect(result.breakable, `${text} on the page`).toBe('yes');
  });
});

/* ---------------------------------------------- Knuth optimization: the generator's comment */

// Vitest runs from the repository root. The claim pinned below is a JSDoc comment on the
// generator rather than a sentence the page shows a reader, so it is read off the file; the two
// guards it describes are recomputed here from the reference.
const optimisationSource = readFileSync(
  path.resolve(process.cwd(), 'src/algorithms/dp/optimisationInput.ts'),
  'utf8',
);

/** The JSDoc block immediately above a declaration, and only that one. */
const docAbove = (source: string, declaration: string): string => {
  const at = source.indexOf(declaration);
  const before = at < 0 ? '' : source.slice(0, at);
  const open = before.lastIndexOf('/**');
  const close = before.lastIndexOf('*/');
  return open >= 0 && close > open ? before.slice(open + 3, close) : '';
};

describe('Knuth optimization: the piles the generator asks for', () => {
  it('describes the two guards it applies, and the saving they leave room for', () => {
    let worst = 1;
    for (let seed = 0; seed < 400; seed++) {
      const piles = generateMerge(seed).piles;
      const { opt, naiveSteps, knuthSteps } = referenceMerge(piles);
      const label = `seed ${seed}`;
      // Guard one: the length-three spans, not the widest ones, and offsets from their own left
      // end.
      const offsets = new Set(
        Array.from({ length: piles.length - 2 }, (_, i) => (opt[i]?.[i + 2] ?? 0) - i),
      );
      expect(
        offsets.size,
        `${label}: every three-pile span splits at the same offset`,
      ).toBeGreaterThan(1);
      // Guard two: at most 70% of the splits left, which is a 30% saving.
      expect(knuthSteps, label).toBeLessThanOrEqual(naiveSteps * 0.7);
      worst = Math.min(worst, 1 - knuthSteps / naiveSteps);
    }
    // Some accepted piles save under a third, so a comment promising a third promises what the
    // guard does not deliver.
    expect(worst, 'every accepted seed saves at least a third after all').toBeLessThan(1 / 3);

    // Equal piles: the optimum of every three-pile span sits at the span's own left end, not in
    // its middle, and the window saves more there than on any seed the generator accepts.
    const flat = referenceMerge(Array.from({ length: 8 }, () => 5));
    expect(Array.from({ length: 6 }, (_, i) => (flat.opt[i]?.[i + 2] ?? 0) - i)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
    expect(1 - flat.knuthSteps / flat.naiveSteps).toBeGreaterThan(worst);

    const comment = docAbove(optimisationSource, 'export function generateMerge');
    expect(comment, 'the generator no longer explains what it is selecting for').not.toBe('');
    expect(comment, 'the accepted piles do not all save a third').not.toMatch(/a third|1\/3|33%/);
    expect(comment, 'the guard is written as a 70% ceiling').toMatch(/70%/);
    expect(comment, 'equal piles split at the left end, not the middle').not.toMatch(
      /in the middle/,
    );
    expect(comment, 'equal piles bind the window harder than any accepted seed').not.toMatch(
      /never binding/,
    );
  });
});
