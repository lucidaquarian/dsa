import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { amortizedUnionFind } from '@/algorithms/complexity/amortizedUnionFind';
import { caseAnalysis } from '@/algorithms/complexity/caseAnalysis';
import { caseValues, SHAPES } from '@/algorithms/complexity/caseInput';
import { generateSubset, suffixSums } from '@/algorithms/recursion/subsetInput';
import { subsetSumBacktracking } from '@/algorithms/recursion/subsetSum';
import { exponentialSearch } from '@/algorithms/searching/exponentialSearch';
import { generatePeakInput, generateSearchInput } from '@/algorithms/searching/input';
import { ternarySearch } from '@/algorithms/searching/ternarySearch';
import { generateSegment, primesUpTo } from '@/algorithms/sieves/input';
import { segmentedSieve } from '@/algorithms/sieves/segmented';
import type { Trace } from '@/engine/trace';

/**
 * The reason a page gives for a number, against what the code did to arrive at it.
 *
 * Every number behind these six was right, and the tests that check the numbers all passed.
 * What was wrong is the clause beside them. A count was the best case "because this shuffle
 * came out already in order" on a shuffle that had not. A bracket's outside was "ruled out
 * without being looked at" over indices the same run had just probed. A start offset was "the
 * first multiple inside the window" with two earlier multiples in that window. A tally of
 * "branches cut" counted branches walked all the way to the end of the list. And two complexity
 * rows named a bound that nothing in the listing earns: an inverse-Ackermann average for a page
 * with no union step to apply it to, and a constant best case for a loop with no early exit.
 *
 * `claimsTheRunSupports.test.ts` guards four other pages against the same family, and the
 * catalogue-wide invariants cover the numbers themselves. Neither can see a right number with
 * the wrong reason printed next to it. So each test here derives the relation the sentence
 * asserts — from a second implementation, or from the trace's own highlights — and checks the
 * page's sentence against it on the inputs where the claim is hardest to hold, rather than
 * checking the sentence against itself.
 */

const messages = (trace: Trace): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const panel = (trace: Trace, name: string): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const range = (from: number, to: number): number[] =>
  from > to ? [] : Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('Why path compression pays for itself: the bound the listing earns', () => {
  /**
   * The page declared an average of O(α(n)). That bound is path compression together with union
   * by rank or by size; with arbitrary linking and compression alone the amortised cost per find
   * is O(log n), which is the three-way split the page's own explainer already draws. The
   * listing has no union at all — the chain is hand-built, precisely because union by rank would
   * never produce it — so there was no step for α to be the bound of.
   */
  it('does not quote α(n) on a page with no union by rank to earn it', () => {
    expect(amortizedUnionFind.complexity.time.average).toBe('O(log n)');
    // The pairing, not the string: compression alone is O(log n) because the linking is
    // arbitrary. If a listing ever gains a union by rank, this is the figure to revisit.
    expect(amortizedUnionFind.source.ts).not.toMatch(/union/);
  });

  it('quotes it only where the listing unions by rank or size', () => {
    const withAlpha: string[] = [];
    for (const meta of registry.all) {
      const { best, average, worst } = meta.complexity.time;
      // 'α(n)' is the inverse Ackermann; the bare 'α' of 'O(1 + α)' is a hash table's load
      // factor and has nothing to do with this.
      if (![best, average, worst].some((s) => s.includes('α(n)'))) continue;
      withAlpha.push(meta.id);
      const at = meta.source.ts.indexOf('union');
      expect(at, `${meta.id} quotes α(n) with no union in its listing`).toBeGreaterThanOrEqual(0);
      expect(
        meta.source.ts.slice(at),
        `${meta.id} quotes α(n) without ranking or sizing its unions`,
      ).toMatch(/rank|size/);
    }
    // union-find itself still quotes it, and still earns it, so the guard is checking something.
    expect(withAlpha).toContain('union-find');
  });

  /**
   * The same conflation one file over. The explainers carry the derivation the declared figure
   * only asserts, so an explainer that credits α(n) to path compression on its own teaches the
   * false half of this directly — which `content/union-find.md` did, on the page that does run
   * both heuristics and so had the right figure for the wrong reason.
   */
  it('never credits α(n) to compression alone in an explainer', () => {
    const dir = path.resolve(process.cwd(), 'content');
    const claims: string[] = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
      const text = readFileSync(path.join(dir, file), 'utf8');
      if (!text.includes('α(n)')) continue;
      // The sentence is the unit a reader takes the claim from, so it is the unit checked: the
      // one that says α(n) has to be the one that names what earns it.
      for (const sentence of text.split(/(?<=\.)\s/)) {
        if (!sentence.includes('α(n)')) continue;
        claims.push(`${file}: ${sentence.slice(0, 60)}`);
        expect(sentence, `${file} credits α(n) without naming rank or size`).toMatch(/rank|size/i);
      }
    }
    // Vacuity guard: if no explainer quotes it any more, this test is not checking anything.
    expect(claims.length, 'some explainer still quotes α(n)').toBeGreaterThan(0);
  });
});

describe('Best, average and worst case: what reaching an endpoint tells you', () => {
  const insertionCosts = (values: readonly number[]): number[] => {
    const a = [...values];
    const costs: number[] = [];
    for (let i = 1; i < a.length; i++) {
      const v = a[i] ?? 0;
      let j = i - 1;
      let comparisons = 0;
      while (j >= 0) {
        comparisons++;
        if ((a[j] ?? 0) <= v) break;
        a[j + 1] = a[j] ?? 0;
        j--;
      }
      a[j + 1] = v;
      costs.push(comparisons);
    }
    return costs;
  };

  /**
   * The sentence read the count back as an arrangement: n − 1 meant the shuffle had come out
   * sorted, n(n−1)/2 meant it had come out reversed. Neither follows, because an insertion can
   * also end by running off the front of the array. Over the grid the fields allow, 3 of the 5
   * runs that cost exactly n − 1 are not sorted and 44 of the 47 that cost exactly n(n−1)/2 are
   * not reversed.
   */
  it('never reads an arrangement off the count', () => {
    let floors = 0;
    let floorsUnsorted = 0;
    let ceilings = 0;
    let ceilingsUnreversed = 0;
    for (const shape of SHAPES) {
      for (let size = 4; size <= 12; size++) {
        for (let seed = 1; seed <= 99; seed++) {
          const values = caseValues({ shape, size, seed });
          const costs = insertionCosts(values);
          const total = costs.reduce((a, b) => a + b, 0);
          const said = messages(caseAnalysis.run({ shape, size, seed })).at(-1) ?? '';
          const label = `${shape} size ${String(size)} seed ${String(seed)}`;
          const ascending = values.every((v, i) => i === 0 || (values[i - 1] ?? 0) <= v);
          const descending = values.every((v, i) => i === 0 || (values[i - 1] ?? 0) >= v);
          if (/\bin order\b/.test(said)) expect(ascending, `${label} is not in order`).toBe(true);
          if (/\breversed\b/.test(said)) expect(descending, `${label} is not reversed`).toBe(true);
          if (total !== size - 1 && total !== (size * (size - 1)) / 2) continue;
          // The sorted and reversed shapes have closing sentences of their own; `landed` is the
          // one that reads a count back, and only the shuffle reaches it.
          const named = shape === 'random';
          if (total === size - 1) {
            if (named) floors++;
            if (named && !ascending) floorsUnsorted++;
            // What the floor does tell you, which is what the sentence now says.
            expect(
              costs.every((c) => c === 1),
              label,
            ).toBe(true);
            if (named) expect(said, label).toContain(`the best case's ${String(size - 1)} exactly`);
          } else {
            if (named) ceilings++;
            if (named && !descending) ceilingsUnreversed++;
            expect(
              costs.every((c, i) => c === i + 1),
              label,
            ).toBe(true);
            if (named)
              expect(said, label).toContain(
                `the worst case's ${String((size * (size - 1)) / 2)} exactly`,
              );
          }
        }
      }
    }
    // Measured over the 891 (size, seed) pairs the fields allow: 5 shuffles land on the floor
    // and 47 on the ceiling, 3 and 44 of them without the arrangement the old sentence named.
    // If any of these falls to zero the sweep has stopped reaching what it is about.
    expect(floors).toBeGreaterThan(3);
    expect(ceilings).toBeGreaterThan(40);
    expect(floorsUnsorted).toBeGreaterThan(0);
    expect(ceilingsUnreversed).toBeGreaterThan(0);
  });
});

describe('Ternary search: the best case the loop cannot have', () => {
  const rounds = (values: number[]): number =>
    ternarySearch.run({ values }).events.filter((e) => e.line === 5).length;

  /**
   * The page declared best O(1). Both branches take the gap d = hi − lo to d − ⌊d/3⌋ − 1, there
   * is no return inside the loop, and the tail scan always runs: the number of rounds is a
   * function of the length alone, so no arrangement of a given size is cheaper than any other.
   * Binary search earns its O(1) with `if (a[mid] === target) return mid`; this listing has no
   * counterpart to that line.
   */
  it('costs the same rounds for every arrangement of a given length', () => {
    const peaks = new Set<number>();
    for (const n of [4, 6, 9, 13, 20, 24]) {
      const seen = new Set<number>();
      for (let seed = 1; seed <= 25; seed++) {
        const { values } = generatePeakInput(seed, n);
        seen.add(rounds(values));
        let at = 0;
        values.forEach((v, i) => {
          if (v > (values[at] ?? 0)) at = i;
        });
        peaks.add(at);
      }
      expect([...seen], `length ${String(n)}`).toHaveLength(1);
      expect([...seen][0], `length ${String(n)}`).toBeGreaterThanOrEqual(1);
    }
    // Different peak positions drive different branch sequences, so the single round count above
    // is a fact about the loop and not about one input shape repeated.
    expect(peaks.size).toBeGreaterThan(5);
  });

  it('declares no case cheaper than the others', () => {
    const { best, average, worst } = ternarySearch.complexity.time;
    expect(best).toBe(worst);
    expect(average).toBe(worst);
  });
});

describe('Exponential search: what the bracket was ruled out by', () => {
  /** Indices the run had highlighted as probes by the time it announced the bracket. */
  const probedBeforeBracket = (
    trace: Trace<'array'>,
  ): { looked: Set<number>; said: string; size: number } => {
    const looked = new Set<number>();
    let said = '';
    for (const e of trace.events) {
      if (e.line === 6 && e.message !== undefined) {
        said = e.message;
        break;
      }
      if (e.type === 'highlight' && e.style === 'compare') for (const i of e.indices) looked.add(i);
    }
    return { looked, said, size: trace.initial.elements.length };
  };

  /**
   * The indices the sentence tells the reader were never looked at. Two forms are recognised: a
   * claim about everything past the bracket's right end, and the flat claim about everything
   * outside it that this test exists to rule out. A sentence matching neither fails rather than
   * passing unexamined — a later rewording has to teach this function the new form.
   */
  const claimedUnseen = (said: string, lo: number, hi: number, size: number): number[] => {
    const past = /Nothing past (\d+) has been looked at/.exec(said);
    if (past) return range(Number(past[1]) + 1, size - 1);
    if (/outside[\s\S]*without (ever )?being looked at/.test(said))
      return [...range(0, lo - 1), ...range(hi + 1, size - 1)];
    throw new Error(`no recognised claim about what went unseen: "${said}"`);
  };

  /**
   * The doubling reads index 0 and then 1, 2, 4, ... up to `bound`, and `lo` is `bound >> 1`:
   * every probe but `lo` and `hi` lands strictly below `lo`. So "everything outside that has
   * been ruled out without being looked at" was false on the left of the bracket whenever the
   * doubling ran at all, which is whenever `lo` is not 0.
   */
  it('says nothing went unlooked-at that the probes had looked at', () => {
    let withProbesBelow = 0;
    let withNone = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const input = generateSearchInput(seed, true);
      const trace = exponentialSearch.run(input);
      const { looked, said, size } = probedBeforeBracket(trace);
      if (said === '' || said.startsWith('The bound ran past')) continue;
      const bracket = /between indices (\d+) and (\d+)/.exec(said);
      expect(bracket, `seed ${String(seed)}: no bracket in "${said}"`).not.toBeNull();
      const lo = Number(bracket?.[1]);
      const hi = Number(bracket?.[2]);
      const label = `seed ${String(seed)}`;
      const unseen = claimedUnseen(said, lo, hi, size);
      expect(
        unseen.filter((i) => looked.has(i)),
        label,
      ).toEqual([]);
      // The right half of the claim is the true half, and has to stay: nothing above the bound
      // is ever read.
      expect(
        [...looked].filter((i) => i > hi),
        label,
      ).toEqual([]);
      const below = [...looked].filter((i) => i < lo);
      if (below.length > 0) {
        withProbesBelow++;
        // Those probes are what rules the left side out, and every one of them came in under
        // the target, so nothing before `lo` can hold it either.
        expect(said, label).toMatch(/the doubling probes that got here all came in below/);
        for (const i of below)
          expect(input.values[i] ?? 0, `${label} index ${String(i)}`).toBeLessThan(input.target);
      } else {
        withNone++;
        // With the bound still 1 the doubling never ran and there is no left side to credit.
        expect(lo, label).toBe(0);
        expect(said, label).not.toMatch(/doubling probes/);
      }
    }
    // Both shapes have to turn up: the first is where the old sentence was false, the second is
    // where it was true and the fix must not have invented a clause about an empty stretch.
    expect(withProbesBelow).toBeGreaterThan(0);
    expect(withNone).toBeGreaterThan(0);
  });
});

describe('Segmented sieve: why a pass starts where it starts', () => {
  /**
   * `first` is `Math.max(p * p, Math.ceil(low / p) * p)`, so calling it "the first multiple of p
   * inside the window" is false exactly when p² overshoots that first multiple — on the page's
   * own default window, p = 17 starts at 289 while 255 and 272 are both in [240, 299]. The
   * multiples in between are skipped because each is p times something smaller than p, so a
   * smaller base prime divides it and crossed it on an earlier pass; p itself is the exception,
   * and is why the clause names it.
   */
  it('names the bound it actually took, and only explains skips it made', () => {
    const windows = [
      { low: 240, high: 299 },
      { low: 2, high: 60 },
      { low: 280, high: 299 },
    ];
    for (let seed = 1; seed <= 12; seed++) windows.push(generateSegment(seed));
    let explained = 0;
    let plain = 0;
    for (const window of windows) {
      const { low, high } = window;
      const base = primesUpTo(Math.floor(Math.sqrt(high)));
      // Who crosses what, replayed independently and in the same ascending order of primes.
      const crossedBy = new Map<number, number>();
      for (const p of base) {
        for (let m = Math.max(p * p, Math.ceil(low / p) * p); m <= high; m += p)
          if (!crossedBy.has(m)) crossedBy.set(m, p);
      }
      const said = messages(segmentedSieve.run(window));
      for (const p of base) {
        const firstMult = Math.ceil(low / p) * p;
        const first = Math.max(p * p, firstMult);
        if (first > high) continue;
        const label = `[${String(low)}, ${String(high)}] p = ${String(p)}`;
        const line = said.find((m) => m.startsWith(`For ${String(p)}, start at`)) ?? '';
        expect(line, label).toContain(`start at ${String(first)} — the later of ${String(p)}²`);
        expect(line, label).toContain(`at or above ${String(low)}`);
        expect(line, label).not.toContain(`the first multiple of ${String(p)} inside the window`);
        const skipped = range(firstMult, first - 1).filter((m) => m % p === 0 && m !== p);
        if (skipped.length > 0) {
          explained++;
          expect(line, label).toContain(`except ${String(p)} itself`);
          // The clause's own claim, checked against the replay rather than argued for.
          for (const m of skipped) {
            const by = crossedBy.get(m);
            expect(by, `${label}: ${String(m)} was crossed by nobody`).toBeDefined();
            expect(by ?? p, `${label}: ${String(m)} was not crossed earlier`).toBeLessThan(p);
          }
        } else {
          plain++;
          expect(line, label).not.toContain('already crossed out');
        }
      }
    }
    // A prime that skips multiples, and a prime that skips none: the first is the case the old
    // sentence was false on, the second is the one the new clause must stay silent about.
    expect(explained).toBeGreaterThan(0);
    expect(plain).toBeGreaterThan(0);
  });
});

describe('Subset sum by backtracking: what turning back costs', () => {
  /** The three ways `go` returns false without recursing, counted apart. */
  const replay = (
    values: readonly number[],
    target: number,
  ): { outOfValues: number; overshoot: number; shortfall: number } => {
    const rest = suffixSums(values);
    let outOfValues = 0;
    let overshoot = 0;
    let shortfall = 0;
    const go = (i: number, sum: number): boolean => {
      if (sum === target) return true;
      if (i === values.length) {
        outOfValues++;
        return false;
      }
      if (sum > target) {
        overshoot++;
        return false;
      }
      if (sum + (rest[i] ?? 0) < target) {
        shortfall++;
        return false;
      }
      if (go(i + 1, sum + (values[i] ?? 0))) return true;
      return go(i + 1, sum);
    };
    go(0, 0);
    return { outOfValues, overshoot, shortfall };
  };

  /**
   * `pruned` counts every call that returned false without recursing, and one of its three sites
   * is arriving at the end of the list — a path walked the whole way down, with nothing beneath
   * it to cut. The page reported that total as "cutting N branches before they were explored"
   * and labelled a panel row "branches cut" with it. On the default input 4 of the 10 were
   * walked to the end; on one generated seed 10 of 13 were.
   *
   * The three reasons printed beside that figure are a claim about those calls, so they belong
   * only where there were some. No generated seed turns back at none, so the sweep carries a
   * target that is met by taking values straight down the list and reaches the end with the
   * figure at nought.
   */
  it('reports the turning back it did, not a pruning it did not', () => {
    const inputs = [
      { values: [7, 3, 12, 5, 9, 4], target: 21 },
      { values: [20, 6, 15, 15, 1, 6, 5], target: 57 },
    ];
    for (let seed = 1; seed <= 12; seed++) inputs.push(generateSubset(seed));
    let withLeaves = 0;
    let withCuts = 0;
    let withReasons = 0;
    let withoutReasons = 0;
    for (const input of inputs) {
      const { outOfValues, overshoot, shortfall } = replay(input.values, input.target);
      const trace = subsetSumBacktracking.run(input);
      const said = messages(trace);
      const closing = said.at(-1) ?? '';
      const label = `${JSON.stringify(input.values)} to ${String(input.target)}`;
      if (outOfValues > 0) withLeaves++;
      if (overshoot + shortfall > 0) withCuts++;
      // Whatever the sentence calls cut, that many branches must have been cut unexplored.
      const cut = /cutting (\d+) branch|(\d+) branches cut/.exec(closing);
      if (cut) {
        expect(Number(cut[1] ?? cut[2]), label).toBe(overshoot + shortfall);
      }
      // And the figure it does report is the one it describes: calls that turned back without
      // looking any deeper, all three reasons together.
      const back = /turn(?:ed|ing) back at (\d+) of them without looking any deeper/.exec(closing);
      expect(back, `${label}: the closing sentence reports no such figure`).not.toBeNull();
      expect(Number(back?.[1]), label).toBe(outOfValues + overshoot + shortfall);
      // The decomposition itself, which is the fact the old sentence conflated: the arrivals at
      // the end of the list narrate themselves, and the rest are the branches really cut.
      expect(
        said.filter((m) => m.startsWith('Out of values with')),
        label,
      ).toHaveLength(outOfValues);
      expect(
        said.filter((m) => m.includes('Cut the whole branch') || m.includes('Cut the branch')),
        label,
      ).toHaveLength(overshoot + shortfall);
      const result = panel(trace, 'result');
      expect(Object.keys(result), label).not.toContain('branches cut');
      expect(result['turned back at'], label).toBe(outOfValues + overshoot + shortfall);
      // The reason list stands or falls with the figure beside it. Only the found sentence
      // carries the list, and the proof sentence cannot reach nought anyway: a walk that
      // answers no has turned back somewhere.
      if (result.found === true) {
        const reasons = /: the sum had passed the target, the values left could not reach it/;
        if (outOfValues + overshoot + shortfall > 0) {
          withReasons++;
          expect(closing, label).toMatch(reasons);
        } else {
          withoutReasons++;
          expect(closing, label).not.toMatch(reasons);
        }
      }
      for (const snapshot of trace.snapshots) {
        for (const state of Object.values(snapshot.auxiliary)) {
          const map = typeof state.state === 'object' && state.state !== null ? state.state : {};
          expect(Object.keys(map), label).not.toContain('branches cut');
        }
      }
    }
    // Both kinds of turning back have to be present, or the conflation the row is about is not
    // being exercised.
    expect(withLeaves).toBeGreaterThan(0);
    expect(withCuts).toBeGreaterThan(0);
    // And both sides of the reason list: a run that turned back, and the run that did not, which
    // is the one the list would be a claim about nothing on.
    expect(withReasons).toBeGreaterThan(0);
    expect(withoutReasons).toBeGreaterThan(0);
  });
});
