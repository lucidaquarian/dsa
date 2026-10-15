import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { fibMemo } from '@/algorithms/dp/fibMemo';
import { extendedGcd } from '@/algorithms/numbers/gcd';
import { recursionTree } from '@/algorithms/recursion/recursionTree';
import { generatePeakInput, peakSchema } from '@/algorithms/searching/input';
import { MAX_SEGMENT_WIDTH, segmentSchema } from '@/algorithms/sieves/input';
import { millerRabin } from '@/algorithms/sieves/millerRabin';
import { segmentedSieve } from '@/algorithms/sieves/segmented';
import { validateInput } from '@/engine/validate';

/**
 * Inputs a page could be handed and never answer.
 *
 * `runSafely` wraps every run in a try/catch, which is enough for a page that throws — the
 * reader gets the message and, from a link, the seeded input beside it. It is no help at all
 * against a run that does not come back. Four pages did not: `gcd-euclid`'s `while (b !== 0)`
 * with b = NaN, `miller-rabin`'s `splitOdd(0)` halving zero, `recursion-tree` recursing on NaN,
 * and `fibonacci-memoization` doing the same — ten seconds to reach the engine's event ceiling,
 * because every one of those events cloned a tree of thousands of nodes. A fifth, the segmented
 * sieve, ran an 8GB heap out after two minutes on a window its own two fields allow.
 *
 * All five came in through a door that was open by design: a declared field the input does not
 * mention is legal, so an old link still opens, and two independent fields bound each other not
 * at all.
 */

const panel = (
  trace: { snapshots: readonly { auxiliary: Record<string, { state: unknown } | undefined> }[] },
  name: string,
): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('a page handed an input that leaves a field out', () => {
  /**
   * The sweep that found three of these. It is a timing test only in the sense that a loop that
   * never ends takes longer than five seconds: the bound is deliberately far above anything a
   * page needs — the whole sweep runs in under a second — because what it catches is unbounded
   * rather than slow, and because the suite runs several files at once on a shared machine.
   * Before the fixes, three pages never returned at all and a fourth took ten seconds to reach
   * the engine's event ceiling.
   */
  it('answers, or throws, but always comes back — on all 299 pages', { timeout: 120000 }, () => {
    const slow: string[] = [];
    let answered = 0;
    let threw = 0;
    for (const meta of registry.all) {
      const started = Date.now();
      try {
        meta.run({});
        answered++;
      } catch {
        threw++;
      }
      const spent = Date.now() - started;
      if (spent > 5000) slow.push(`${meta.id}: ${String(spent)}ms`);
    }
    expect(slow).toEqual([]);
    expect(answered + threw).toBe(registry.all.length);
    // Most pages read an array they were not given and throw a TypeError, which `runSafely`
    // turns into a message. That is the designed outcome; a page that never returns is not.
    expect(answered).toBeGreaterThan(20);
  });

  it('gcd-euclid finishes with one of the two numbers missing', () => {
    const trace = extendedGcd.run({ a: 1071 } as never);
    expect(trace.events.length).toBeGreaterThan(0);
    expect(trace.events.length).toBeLessThan(200);
    // The field's own default stands in for what the link did not carry, so the page is about a
    // pair of real numbers rather than about NaN: gcd(1071, 462) = 21 by Euclid's own rounds.
    expect(panel(trace, 'result').gcd).toBe(21);
    expect(JSON.stringify(trace.events)).not.toMatch(/NaN/);
  });

  it('miller-rabin finishes with nothing given at all', () => {
    const trace = millerRabin.run({} as never);
    expect(trace.events.length).toBeGreaterThan(0);
    expect(trace.events.length).toBeLessThan(400);
    expect(JSON.stringify(trace.events)).not.toMatch(/NaN/);
  });

  it('the recursive pages finish with nothing given at all', () => {
    for (const meta of [recursionTree, fibMemo]) {
      const started = Date.now();
      const trace = meta.run({} as never);
      expect(trace.events.length, meta.id).toBeGreaterThan(0);
      expect(Date.now() - started, meta.id).toBeLessThan(5000);
      expect(JSON.stringify(trace.events), meta.id).not.toMatch(/NaN/);
    }
  });
});

describe('the segmented sieve: a window wider than the page can draw', () => {
  it('is refused at the door, by a rule neither field could state', () => {
    expect(validateInput(segmentSchema, { low: 2, high: 9200 })).toBe(
      `The window holds 9199 numbers; this page draws at most ${String(MAX_SEGMENT_WIDTH)} at a time.`,
    );
    expect(validateInput(segmentSchema, { low: 2, high: 400 })).toMatch(/at most/);
    // At the cap and under it, nothing changes.
    expect(validateInput(segmentSchema, { low: 2, high: MAX_SEGMENT_WIDTH + 1 })).toBeNull();
    expect(validateInput(segmentSchema, { low: 240, high: 299 })).toBeNull();
    for (let seed = 0; seed < 40; seed++) {
      const input = segmentedSieve.generateInput(seed);
      expect(validateInput(segmentSchema, input), `seed ${String(seed)}`).toBeNull();
    }
  });

  it('builds a trace a tab can hold, even when run directly', () => {
    const started = Date.now();
    const trace = segmentedSieve.run({ low: 2, high: 9200 });
    expect(Date.now() - started).toBeLessThan(5000);
    expect(trace.events.length).toBeLessThan(600);
    // The cell references the snapshots hold used to be the sum 1 + 2 + … + N, quadratic in the
    // width: 57,351 of them for a window of 300, and 14.6 million for one of 4,000.
    const references = trace.events.reduce(
      (sum, event) =>
        sum + ('cells' in event && Array.isArray(event.cells) ? event.cells.length : 0),
      0,
    );
    expect(references).toBeLessThan(4000);
  });

  it('still finds the primes in the window it draws', () => {
    const trace = segmentedSieve.run({ low: 240, high: 299 });
    const said = [...trace.events].reverse().find((e) => e.message !== undefined)?.message ?? '';
    // 241, 251, 257, 263, 269, 271, 277, 281, 283, 293 — by the definition, not by the page.
    const reference: number[] = [];
    for (let n = 240; n <= 299; n++) {
      let prime = n > 1;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
      if (prime) reference.push(n);
    }
    expect(said).toContain(reference.join(', '));
  });
});

describe('ternary search: an input the page generates for itself', () => {
  /**
   * `generatePeakInput` walked outward from the peak subtracting 2 to 6 a step with no floor, so
   * a long side ran under 1 and past zero. Six seeds in the first three million do it at the
   * default size of 13 — the seeds below — and about one in four does at size 24.
   */
  it('stays inside its own declared range on the seeds that broke it', () => {
    for (const seed of [82741, 226483, 304559, 666666, 1278480, 2451863]) {
      const input = generatePeakInput(seed);
      expect(validateInput(peakSchema(), input), `seed ${String(seed)}`).toBeNull();
      expect(Math.min(...input.values), `seed ${String(seed)}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('stays inside it, and unimodal, across sizes and seeds', () => {
    let checked = 0;
    // Checked in plain code and asserted once. The same 16,000 inputs went through `expect` per
    // element before — about a million calls — which took 6.3 seconds on an idle machine and
    // timed out on a busy one, making the slowest test in the suite the one most likely to fail
    // for a reason that is not about the code. Collecting offenders is also a better failure:
    // it names every seed that breaks the rule rather than the first.
    const offenders: string[] = [];
    for (const size of [3, 4, 13, 24]) {
      for (let seed = 0; seed < 4000; seed++) {
        const values = generatePeakInput(seed, size).values;
        checked++;
        const at = `size ${String(size)} seed ${String(seed)}`;
        if (values.length !== size) {
          offenders.push(`${at}: ${String(values.length)} values`);
          continue;
        }
        const peakAt = values.indexOf(Math.max(...values));
        for (let i = 1; i < values.length; i++) {
          const before = values[i - 1] ?? 0;
          const here = values[i] ?? 0;
          // Strictly up to the peak and strictly down after it: a flat pair would make the
          // search's "which side holds the peak" question unanswerable.
          if (i <= peakAt ? here <= before : here >= before) {
            offenders.push(`${at} at ${String(i)}: ${String(before)} then ${String(here)}`);
          }
          if (here < 1 || here > 99 || !Number.isInteger(here)) {
            offenders.push(`${at} at ${String(i)}: ${String(here)} is outside 1 to 99`);
          }
        }
      }
    }
    expect(offenders.slice(0, 10)).toEqual([]);
    expect(checked).toBe(16000);
  });
});
