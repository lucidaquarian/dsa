import { describe, expect, it } from 'vitest';
import { explainers } from '@content/index';
import { millerRabin } from '@/algorithms/sieves/millerRabin';
import { segmentedSieve } from '@/algorithms/sieves/segmented';
import { sieveOfEratosthenes } from '@/algorithms/sieves/eratosthenes';
import { trialDivision } from '@/algorithms/sieves/trialDivision';
import { splitOdd } from '@/algorithms/sieves/input';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'array' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 14 }, (_, i) => i + 1);

/** Primality by definition, used as the reference for all four pages. */
function prime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/** The cells a page leaves marked with a given style, read back as numbers. */
function marked(trace: Trace<'grid'>, style: string): number[] {
  const snapshot = lastOf(trace);
  const out: number[] = [];
  for (const highlight of snapshot.highlights) {
    if (highlight.style !== style) continue;
    for (const [r, c] of highlight.cells) {
      const value = snapshot.cells[r]?.[c];
      if (typeof value === 'number') out.push(value);
    }
  }
  return out.sort((a, b) => a - b);
}

describe('Sieve of Eratosthenes', () => {
  it('leaves exactly the primes standing', () => {
    for (const seed of SEEDS) {
      const input = sieveOfEratosthenes.generateInput(seed);
      const trace = sieveOfEratosthenes.run(input);
      const expected: number[] = [];
      for (let n = 2; n <= input.limit; n++) if (prime(n)) expected.push(n);
      expect(marked(trace, 'found'), `seed ${String(seed)}`).toEqual(expected);
      expect(Number(result(lastOf(trace).auxiliary.result?.state).primes)).toBe(expected.length);
    }
  });

  it('crosses out every composite exactly once', () => {
    for (const seed of SEEDS) {
      const input = sieveOfEratosthenes.generateInput(seed);
      const trace = sieveOfEratosthenes.run(input);
      let composites = 0;
      for (let n = 2; n <= input.limit; n++) if (!prime(n)) composites++;
      const reported = result(lastOf(trace).auxiliary.result?.state);
      expect(Number(reported['numbers crossed out']), `seed ${String(seed)}`).toBe(composites);
      /**
       * The inner loop's step count is where starting at p² shows up at all: the set of
       * composites is the same whether the loop starts at p² or at 2p, so counting what was
       * crossed cannot tell the two apart. This counts the steps taken.
       */
      let steps = 0;
      for (let p = 2; p * p <= input.limit; p++)
        if (prime(p)) steps += Math.floor((input.limit - p * p) / p) + 1;
      expect(Number(reported['multiples visited']), `seed ${String(seed)}`).toBe(steps);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = sieveOfEratosthenes.generateInput(seed);
      const a = sieveOfEratosthenes.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(sieveOfEratosthenes.run(input).events));
      expectValidLineReferences(sieveOfEratosthenes, a);
    }
  });
});

describe('Segmented sieve', () => {
  it('finds the primes in its window and no others', () => {
    for (const seed of SEEDS) {
      const input = segmentedSieve.generateInput(seed);
      const trace = segmentedSieve.run(input);
      const expected: number[] = [];
      for (let n = input.low; n <= input.high; n++) if (prime(n)) expected.push(n);
      expect(marked(trace, 'found'), `seed ${String(seed)}`).toEqual(expected);
    }
  });

  it('holds only the window, and uses only the primes below the root', () => {
    for (const seed of SEEDS) {
      const input = segmentedSieve.generateInput(seed);
      const reported = result(lastOf(segmentedSieve.run(input)).auxiliary.result?.state);
      const root = Math.floor(Math.sqrt(input.high));
      let base = 0;
      for (let n = 2; n <= root; n++) if (prime(n)) base++;
      expect(Number(reported['base primes']), `seed ${String(seed)}`).toBe(base);
      expect(Number(reported['entries held'])).toBe(input.high - input.low + 1);
      expect(Number(reported['entries held'])).toBeLessThan(input.high);
    }
  });

  it('sieves a window well away from zero', () => {
    // Starting at 2 would just be the plain sieve, and would show nothing about offsets.
    for (const seed of SEEDS) {
      const input = segmentedSieve.generateInput(seed);
      expect(input.low, `seed ${String(seed)}`).toBeGreaterThan(100);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = segmentedSieve.generateInput(seed);
      const a = segmentedSieve.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(segmentedSieve.run(input).events));
      expectValidLineReferences(segmentedSieve, a);
    }
  });
});

describe('Primality by trial division', () => {
  it('agrees with the definition, and names a real factor when it says composite', () => {
    for (const seed of SEEDS) {
      const input = trialDivision.generateInput(seed);
      const reported = result(lastOf(trialDivision.run(input)).auxiliary.result?.state);
      expect(reported.prime, `seed ${String(seed)}: ${String(input.n)}`).toBe(prime(input.n));
      if (reported.prime === false) {
        const factor = Number(reported['smallest factor']);
        expect(input.n % factor).toBe(0);
        for (let d = 2; d < factor; d++) expect(input.n % d).not.toBe(0);
      }
    }
  });

  it('never tries a divisor past the square root, and stops at the first factor', () => {
    for (const seed of SEEDS) {
      const input = trialDivision.generateInput(seed);
      const reported = result(lastOf(trialDivision.run(input)).auxiliary.result?.state);
      const root = Math.floor(Math.sqrt(input.n));
      expect(Number(reported['divisors tried']), `seed ${String(seed)}`).toBeLessThanOrEqual(
        1 + Math.floor((root - 1) / 2),
      );
      if (reported.prime === false) expect(Number(reported['divisors tried'])).toBeLessThan(root);
    }
  });

  it('reaches both answers, and its composites have no tiny factor', () => {
    const answers = new Set<unknown>();
    for (const seed of SEEDS) {
      const input = trialDivision.generateInput(seed);
      const reported = result(lastOf(trialDivision.run(input)).auxiliary.result?.state);
      answers.add(reported.prime);
      // A composite divisible by 3 is settled on the second divisor and shows no walk.
      if (reported.prime === false)
        expect(Number(reported['smallest factor']), `seed ${String(seed)}`).toBeGreaterThan(10);
    }
    expect(answers).toEqual(new Set([true, false]));
  });

  it('calls two prime, and names no factor for the primes below nine', () => {
    /**
     * The root of 2 and of 3 is 1, so the loop has nothing to walk and the answer rests on the
     * parity test alone. Seeding the divisor list with 2 whatever the root was made the page
     * declare 2 composite, with 2 as its own smallest factor.
     */
    for (const n of [2, 3, 5, 7]) {
      const reported = result(lastOf(trialDivision.run({ n })).auxiliary.result?.state);
      expect(reported.prime, `n = ${String(n)}`).toBe(prime(n));
      expect(reported['smallest factor'], `n = ${String(n)}`).toBeUndefined();
    }
  });

  it('narrates no divisor the displayed loop would not reach', () => {
    /**
     * The loop on display starts at 3 and runs while d * d <= n, so a step pointing at its body
     * must name an odd divisor no larger than the root. Two belongs to the parity test on line 3;
     * when the loop claimed it instead, the page tried 2 against 3 and then concluded that
     * nothing up to 1 divides 3.
     */
    const named = /^(\d+) (?:divides|does not divide)/;
    const sizes = [
      2,
      3,
      4,
      5,
      9,
      25,
      899,
      ...SEEDS.map((seed) => trialDivision.generateInput(seed).n),
    ];
    for (const n of sizes) {
      for (const ev of trialDivision.run({ n }).events) {
        if (ev.line !== 5 || ev.message === undefined) continue;
        const match = named.exec(ev.message);
        if (match === null) continue;
        const d = Number(match[1] ?? Number.NaN);
        const where = `n = ${String(n)}, divisor ${String(d)}`;
        expect(d % 2, where).toBe(1);
        expect(d * d, where).toBeLessThanOrEqual(n);
      }
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = trialDivision.generateInput(seed);
      const a = trialDivision.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(trialDivision.run(input).events));
      expectValidLineReferences(trialDivision, a);
    }
  });
});

/**
 * Modular exponentiation over BigInt. The page's own powerMod squares in a double, which stops
 * being exact above 94,906,265 — well short of the exactness bound the verdict names — so the
 * witness test is rebuilt here from the definition rather than borrowed.
 */
function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let out = 1n % modulus;
  let b = base % modulus;
  for (let e = exponent; e > 0n; e /= 2n) {
    if (e % 2n === 1n) out = (out * b) % modulus;
    b = (b * b) % modulus;
  }
  return out;
}

/**
 * Whether base a says nothing against n: a^d ≡ 1, or one of the squarings reaches n − 1. False
 * means a is a witness, so n is composite; true means n is a strong pseudoprime to that base.
 */
function saysNothing(a: bigint, n: bigint): boolean {
  let d = n - 1n;
  let s = 0n;
  while (d % 2n === 0n) {
    d /= 2n;
    s += 1n;
  }
  let x = modPow(a, d, n);
  if (x === 1n || x === n - 1n) return true;
  for (let r = 1n; r < s; r += 1n) {
    x = (x * x) % n;
    if (x === n - 1n) return true;
  }
  return false;
}

/** What the page says at its verdict step, for a number no base called composite. */
function verdicts(n: number): string[] {
  return millerRabin
    .run({ n })
    .events.filter((ev) => ev.line === 13)
    .flatMap((ev) => (ev.message === undefined ? [] : [ev.message]));
}

/** The bases a verdict says it tried, read back out of the sentence. */
function basesIn(text: string): bigint[] {
  const named = /No witness among ([\d, ]+?), so/.exec(text);
  return (named?.[1] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => BigInt(part));
}

/** The number a sentence names as the end of the fixed bases' exactness, as digits. */
function boundIn(text: string): number | null {
  const named = /\b(?:exact|exhaustive)(?:ly)? below ([\d,]+)/.exec(text);
  return named === null ? null : Number((named[1] ?? '').replace(/,/g, ''));
}

describe('Miller-Rabin witnesses', () => {
  it('splits n − 1 into an odd part and a power of two', () => {
    for (const value of [4, 10, 36, 560, 1008]) {
      const { d, s } = splitOdd(value);
      expect(d % 2, String(value)).toBe(1);
      expect(d * 2 ** s).toBe(value);
    }
  });

  it('calls composite exactly the composites, on these bases', () => {
    for (const seed of SEEDS) {
      const input = millerRabin.generateInput(seed);
      const reported = result(lastOf(millerRabin.run(input)).auxiliary.result?.state);
      expect(reported.composite === true, `seed ${String(seed)}: ${String(input.n)}`).toBe(
        !prime(input.n),
      );
    }
  });

  it('names a witness that really is one', () => {
    for (const seed of SEEDS) {
      const input = millerRabin.generateInput(seed);
      const reported = result(lastOf(millerRabin.run(input)).auxiliary.result?.state);
      if (reported.composite !== true) continue;
      const a = Number(reported.witness);
      const { d, s } = splitOdd(input.n - 1);
      // Recomputed here: a witness must miss 1 at a^d and n−1 at every squaring.
      let x = 1;
      for (let i = 0; i < d; i++) x = (x * a) % input.n;
      let allowed = x === 1 || x === input.n - 1;
      for (let r = 1; r < s && !allowed; r++) {
        x = (x * x) % input.n;
        if (x === input.n - 1) allowed = true;
      }
      expect(allowed, `seed ${String(seed)}: ${String(a)} is no witness`).toBe(false);
    }
  });

  it('is not fooled by a Carmichael number, which Fermat is', () => {
    // 561 = 3 · 11 · 17 passes the Fermat test for every base coprime to it.
    const reported = result(lastOf(millerRabin.run({ n: 561 })).auxiliary.result?.state);
    expect(reported.composite).toBe(true);
    const truePrime = result(lastOf(millerRabin.run({ n: 1009 })).auxiliary.result?.state);
    expect(truePrime['probably prime']).toBe(true);
  });

  it('names an exactness bound that is a composite every one of its bases misses', () => {
    /**
     * The verdict step and the explainer both tell the reader the fixed bases settle primality
     * outright below some number. That number is not a matter of phrasing: by definition it is
     * the smallest composite that is a strong pseudoprime to all of them, so the test reads back
     * whatever the page names and holds the definition against it. The page used to say "exact
     * below about three million", a thousandth of the truth, and a boundary that is nowhere —
     * no composite below three million escapes 2, 3, 5 and 7 at all, which the sweep in the
     * next test settles for the first hundred thousand of them.
     */
    const spoken = [millerRabin.generateInput(9).n, 1999, 99991].flatMap(verdicts);
    expect(spoken.length, 'miller-rabin: no run reached the verdict step').toBe(3);
    const texts = [...spoken, explainers['miller-rabin'] ?? ''];
    for (const text of texts)
      expect(boundIn(text), `miller-rabin: no exactness bound named in "${text}"`).not.toBeNull();
    const named = [...new Set(texts.map(boundIn))];
    expect(named, 'miller-rabin: the page and the explainer name different bounds').toHaveLength(1);
    const bound = named[0] ?? 0;
    expect(Number.isSafeInteger(bound), `miller-rabin: bound ${String(bound)}`).toBe(true);

    // The bound has to be composite, so exhibit its smallest factor,
    let factor = 0;
    for (let d = 2; d * d <= bound && factor === 0; d++) if (bound % d === 0) factor = d;
    expect(
      factor,
      `miller-rabin: ${String(bound)} is prime, so it is no composite the bases miss`,
    ).toBeGreaterThan(1);
    // every base the verdict lists has to say nothing against it,
    const bases = basesIn(spoken[0] ?? '');
    expect(bases.length, 'miller-rabin: the verdict lists no bases').toBeGreaterThan(1);
    for (const a of bases)
      expect(
        saysNothing(a, BigInt(bound)),
        `miller-rabin: base ${String(a)} is a witness for ${String(bound)}, so the bases are ` +
          'exact past the bound the page names',
      ).toBe(true);
    // and a base outside the set has to catch it, or the bound is not about these four.
    expect(
      saysNothing(11n, BigInt(bound)),
      `miller-rabin: base 11 misses ${String(bound)} too`,
    ).toBe(false);
  });

  it('is exact over every number its input panel accepts', () => {
    /**
     * run() coerces what it is given to an odd number, and the panel caps it, so the numbers the
     * page can be shown are the odd ones below that ceiling. Every odd composite among them is
     * swept here, each witnessed from the definition rather than through the page. That is the
     * exactness the explainer claims, and it bounds the claim from below too: the smallest
     * composite all four bases miss cannot sit under a ceiling where all of them are still
     * catching everything.
     */
    const field = millerRabin.inputSchema.fields.find((f) => f.key === 'n');
    const ceiling = field?.kind === 'int' ? field.range[1] : 0;
    expect(ceiling, 'miller-rabin: the input panel no longer caps n').toBeGreaterThan(1000);
    const bases = basesIn(verdicts(1999)[0] ?? '');
    const escaped: number[] = [];
    let composites = 0;
    for (let n = 9; n <= ceiling; n += 2) {
      if (prime(n)) continue;
      composites++;
      if (!bases.some((a) => !saysNothing(a, BigInt(n)))) escaped.push(n);
    }
    expect(composites, 'miller-rabin: the sweep found no composites to test').toBeGreaterThan(1000);
    expect(escaped, 'miller-rabin: these composites escape every base').toEqual([]);
    expect(
      boundIn(explainers['miller-rabin'] ?? '') ?? 0,
      'miller-rabin: the exactness bound sits below numbers the bases are already exact over',
    ).toBeGreaterThan(ceiling);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = millerRabin.generateInput(seed);
      const a = millerRabin.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(millerRabin.run(input).events));
      expectValidLineReferences(millerRabin, a);
    }
  });
});
