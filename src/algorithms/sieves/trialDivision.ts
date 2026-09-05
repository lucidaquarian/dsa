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
    const candidates: number[] = [2];
    for (let d = 3; d <= root; d += 2) candidates.push(d);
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

    t.line(4)
      .say(
        `Is ${String(n)} prime? Only divisors up to √${String(n)} = ${String(root)} need testing: ` +
          'if n has a factor above its root, the matching factor is below it and would have ' +
          `been found first. That is ${plural(candidates.length, 'candidate')} rather than ` +
          `${String(n - 2)}.`,
      )
      .note('start');
    show();

    for (let i = 0; i < candidates.length; i++) {
      const d = candidates[i] ?? 2;
      tried++;
      if (n % d === 0) {
        factor = d;
        t.line(5)
          .say(
            `${String(d)} divides ${String(n)} — it is ${String(d)} × ${String(n / d)}. That ` +
              'settles it: composite, and there is no reason to look further.',
          )
          .highlight([i], 'error');
        show();
        break;
      }
      t.line(5)
        .say(`${String(d)} does not divide ${String(n)}.`)
        .highlight([i], 'compare');
      show();
    }

    t.highlight([], 'compare');
    if (factor !== null) {
      t.line(5)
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
    t.auxiliary('result', 'map', { n, prime: true, 'divisors tried': tried, 'square root': root });
    return t.finish();
  },
});
