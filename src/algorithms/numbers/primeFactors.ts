import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { factorSchema, generateFactor, type FactorInput } from './input';

const source = `function factorise(n: number): number[] {
  const out: number[] = [];
  for (let d = 2; d * d <= n; d++) {
    while (n % d === 0) {                 // divide it out as often as it goes
      out.push(d);
      n /= d;
    }
  }
  if (n > 1) out.push(n);                 // whatever is left is prime
  return out;
}
`;

export const primeFactors = defineAlgorithm({
  id: 'prime-factorisation',
  name: 'Prime factorisation',
  category: 'maths',
  structure: 'array',
  complexity: {
    time: { best: 'O(log n)', average: 'O(√n)', worst: 'O(√n)' },
    space: 'O(log n)',
  },
  tags: ['number-theory', 'primes', 'trial-division'],
  source: { ts: source },
  inputSchema: factorSchema,
  generateInput: (seed) => generateFactor(seed),
  run(input: FactorInput) {
    const original = Math.max(2, Math.round(input.n));
    const t = ArrayTracer.fromValues([]);
    let left = original;
    let tried = 0;
    const found: number[] = [];

    const show = (d: number): void => {
      t.auxiliary('dividing', 'map', {
        'left to factorise': left,
        trying: d,
        'stop after': Math.floor(Math.sqrt(left)),
        'divisors tried': tried,
      });
    };

    t.line(3)
      .say(
        `Take out the smallest factor of ${String(original)} that divides it, again and again. ` +
          'Every factor found is prime, because anything smaller was divided out first — the ' +
          'test for primality never has to be made.',
      )
      .note('start');
    show(2);

    for (let d = 2; d * d <= left; d++) {
      tried++;
      if (left % d !== 0) {
        // No note on a candidate that divides nothing. One per candidate is a step marker, not a
        // phase, and it is not harmlessly ignored: the count lands inside the 2..8 window
        // whenever the trial divisions happen to be few, so 3405 of the 19999 legal n — n = 6640
        // among them — used to label the axis `skip 3 | skip 4 | skip 6 | skip 7`. The sentence
        // rides the auxiliary emit that already follows instead of an event of its own.
        t.line(3).say(`${String(d)} does not divide ${String(left)}.`);
        show(d);
        continue;
      }
      while (left % d === 0) {
        left /= d;
        found.push(d);
        t.line(5)
          .say(
            `${String(d)} divides: take it out, leaving ${String(left)}.` +
              (left % d === 0 ? ` It goes again.` : ''),
          )
          .append(d);
        t.highlight([found.length - 1], 'found');
        show(d);
      }
    }

    if (left > 1) {
      found.push(left);
      t.line(9)
        .say(
          `Nothing up to the square root of ${String(left)} divides it, so ${String(left)} is ` +
            'itself prime — there is no need to keep going, since a composite number always has ' +
            'a factor no larger than its own square root.',
        )
        .append(left);
      t.highlight([found.length - 1], 'active');
      show(left);
    }

    const product = found.reduce((a, b) => a * b, 1);
    t.line(10)
      .say(
        `${String(original)} = ${found.join(' × ')}${
          product === original ? '' : ' (which does not multiply back — a bug)'
        }. ${plural(tried, 'divisor')} tried, none above the square root, which is why this is ` +
          'square-root work rather than a walk to n.',
      )
      .highlight(
        found.map((_, i) => i),
        'found',
      );
    t.auxiliary('result', 'map', {
      n: original,
      factors: found.join(' × '),
      distinct: new Set(found).size,
      'divisors tried': tried,
    });
    return t.finish();
  },
});
