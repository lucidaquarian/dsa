import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateCandidate, numberSchema, type NumberInput } from './input';

const source = `function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;                // two is the only even prime
  for (let d = 3; d * d <= n; d += 2) {           // odd divisors only, up to the root
    if (n % d === 0) return false;
  }
  return true;
}
`;

export const trialDivision = defineAlgorithm({
  id: 'trial-division',
  name: 'Primality by trial division',
  category: 'maths',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(√n)', worst: 'O(√n)' }, space: 'O(1)' },
  tags: ['primes', 'divisibility', 'square-root'],
  source: { ts: source },
  inputSchema: numberSchema,
  generateInput: (seed) => generateCandidate(seed),
  run(input: NumberInput) {
    const n = Math.max(2, Math.round(input.n));
    const root = Math.floor(Math.sqrt(n));
    // Two is tried on its own, as the displayed source does, so that the loop can step over the
    // even numbers. An even n is settled by that one test and never reaches the loop, so two is
    // the only divisor it ever meets.
    const odds: number[] = [];
    if (n % 2 !== 0) for (let d = 3; d <= root; d += 2) odds.push(d);
    const candidates = [2, ...odds];
    const t = ArrayTracer.fromValues(candidates);
    let tried = 0;
    let factor: number | null = null;

    const show = (): void => {
      t.auxiliary('testing', 'map', {
        n,
        'square root': root,
        'divisors tried': tried,
        'of these many': candidates.length,
      });
    };

    // For the smallest few n the full divisor list is no longer than the shortlist, and boasting
    // of a saving that is not there reads as arithmetic the reader can see through.
    const saving =
      n - 2 > candidates.length
        ? ` That is ${plural(candidates.length, 'candidate')} rather than ${String(n - 2)}.`
        : '';

    t.line(4)
      .say(
        `Is ${String(n)} prime? Two is tried on its own, and past that only odd divisors up to ` +
          `√${String(n)} = ${String(root)} need testing: if n has a factor above its root, the ` +
          `matching factor is below it and would have been found first.${saving}`,
      )
      .note('start');
    show();

    tried++;
    if (n === 2) {
      // The one case where the smallest divisor of n is n: 2 = 2 x 1 leaves nothing smaller.
      t.line(3)
        .say(
          'Two divides two, of course — but the quotient is 1, so this is 2 = 2 × 1 and not a ' +
            'factorisation into anything smaller. There is nothing between 1 and 2 to divide it, ' +
            'which makes two the one even prime.',
        )
        .highlight([0], 'found');
      show();
      t.auxiliary('result', 'map', {
        n,
        prime: true,
        'divisors tried': tried,
        'square root': root,
      });
      return t.finish();
    }
    if (n % 2 === 0) {
      factor = 2;
      t.line(3)
        .say(
          `2 divides ${String(n)} — it is 2 × ${String(n / 2)}. That settles it: composite, ` +
            'and no even number above two ever needs the loop at all.',
        )
        .highlight([0], 'error');
      show();
    } else {
      t.line(3)
        .say(
          `2 does not divide ${String(n)}, so it is odd — and nothing even divides an odd ` +
            'number. That is what lets the loop go 3, 5, 7, … and skip half the work.',
        )
        .highlight([0], 'compare');
      show();
    }

    for (let i = 0; factor === null && i < odds.length; i++) {
      const d = odds[i] ?? 3;
      tried++;
      // Two sits in front of the odd divisors in the displayed array.
      const at = i + 1;
      if (n % d === 0) {
        factor = d;
        t.line(5)
          .say(
            `${String(d)} divides ${String(n)} — it is ${String(d)} × ${String(n / d)}. That ` +
              'settles it: composite, and there is no reason to look further.',
          )
          .highlight([at], 'error');
        show();
        break;
      }
      t.line(5)
        .say(`${String(d)} does not divide ${String(n)}.`)
        .highlight([at], 'compare');
      show();
    }

    t.highlight([], 'compare');
    if (factor !== null) {
      t.line(factor === 2 ? 3 : 5)
        .say(
          `${String(n)} = ${String(factor)} × ${String(n / factor)}, so it is composite. Note ` +
            'what this does *not* say: finding one factor is easy, and finding all of them for ' +
            'a large number is not.',
        )
        .highlight([candidates.indexOf(factor)], 'error');
      t.auxiliary('result', 'map', {
        n,
        prime: false,
        'smallest factor': factor,
        'divisors tried': tried,
      });
      return t.finish();
    }

    if (odds.length === 0) {
      // n is 3, 5 or 7: the loop's own guard, 3 x 3 <= n, is false before the first iteration.
      t.line(7)
        .say(
          `${String(n)} is odd, and 3 × 3 already overshoots it, so the loop never runs: there ` +
            `is no divisor between 2 and √${String(n)} left to try, and ${String(n)} is prime.`,
        )
        .highlight([0], 'found');
    } else {
      t.line(7)
        .say(
          `Nothing up to ${String(root)} divides ${String(n)}, so it is prime. ` +
            `${plural(tried, 'divisor')} tried — and for a number with hundreds of digits that ` +
            'count is astronomical, which is why serious primality testing does something else ' +
            'entirely.',
        )
        .highlight(
          candidates.map((_, i) => i),
          'found',
        );
    }
    t.auxiliary('result', 'map', { n, prime: true, 'divisors tried': tried, 'square root': root });
    return t.finish();
  },
});
