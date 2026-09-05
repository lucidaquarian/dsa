import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateKaratsuba, karatsubaSchema, splitWidth, type KaratsubaInput } from './divideInput';

const source = `function karatsuba(x: number, y: number, size: number): number {
  if (size === 1) return x * y;                    // one digit each: a real multiplication
  const m = size / 2, p = 10 ** m;
  const a = Math.floor(x / p), b = x % p;          // x is a·10^m + b
  const c = Math.floor(y / p), d = y % p;          // y is c·10^m + d
  const hi = karatsuba(a, c, m);                   // product 1: the top halves
  const lo = karatsuba(b, d, m);                   // product 2: the bottom halves
  const dif = karatsuba(abs(a - b), abs(c - d), m) * sign(a - b) * sign(c - d);
  const mid = hi + lo - dif;                       // ...which is exactly a·d + b·c
  return hi * p * p + mid * p + lo;
}
`;

const ROOT = 'n0';

/** Where a node of a perfect ternary tree is drawn: `depth` levels down, `ordinal` from the left. */
function spot(depth: number, ordinal: number, levels: number): { x: number; y: number } {
  const leaves = 3 ** levels;
  const span = 3 ** (levels - depth);
  const centre = ordinal * span + (span - 1) / 2;
  return { x: leaves > 1 ? centre / (leaves - 1) : 0.5, y: levels > 0 ? depth / levels : 0.5 };
}

const sign = (v: number): number => (v < 0 ? -1 : 1);

export const karatsuba = defineAlgorithm({
  id: 'karatsuba',
  name: 'Karatsuba multiplication',
  category: 'maths',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n^1.585)', average: 'O(n^1.585)', worst: 'O(n^1.585)' },
    space: 'O(n)',
  },
  tags: ['divide-and-conquer', 'arithmetic', 'recursive', 'conceptual'],
  source: { ts: source },
  inputSchema: karatsubaSchema,
  generateInput: (seed) => generateKaratsuba(seed),
  run(input: KaratsubaInput) {
    const x = Math.max(10, Math.min(9999, Math.round(input.a)));
    const y = Math.max(10, Math.min(9999, Math.round(input.b)));
    const width = splitWidth(x, y);
    const levels = Math.round(Math.log2(width));
    const t = GraphTracer.fromSpec({
      directed: true,
      weighted: false,
      nodes: [{ id: ROOT, label: 'x×y', pos: spot(0, 0, levels) }],
      edges: [],
    });

    let made = 0;
    let mults = 0;
    const leaves: string[] = [];
    const tally = (): void => {
      t.auxiliary('products', 'map', {
        'digit products': mults,
        'long multiplication': width * width,
      });
    };

    t.line(3)
      .say(
        `${x} × ${y}, padded to ${plural(width, 'digit')} each. Long multiplication writes a ` +
          `digit product for every pair of digits, which is ${width * width} of them. Splitting ` +
          'each number in half turns one product into four half-size ones, which buys nothing — ' +
          'so the trick has to be getting the same answer from three.',
      )
      .note('start');
    tally();

    const kara = (
      a: number,
      b: number,
      size: number,
      depth: number,
      ordinal: number,
      id: string,
    ): number => {
      if (size === 1) {
        mults++;
        const value = a * b;
        t.line(2)
          .say(
            `${a} × ${b} = ${value}. Single digits, so this is a multiplication that actually ` +
              `gets done: ${plural(mults, 'digit product')} so far.`,
          )
          .setNodeMeta(id, '', value);
        t.visit(id);
        leaves.push(id);
        tally();
        return value;
      }

      const m = size / 2;
      const p = 10 ** m;
      const hiA = Math.floor(a / p);
      const loA = a % p;
      const hiB = Math.floor(b / p);
      const loB = b % p;
      t.line(4)
        .say(
          `Split ${a} into ${hiA} and ${loA}, and ${b} into ${hiB} and ${loB}. The full product ` +
            `is ${hiA}·${hiB}·${p * p} + (${hiA}·${loB} + ${loA}·${hiB})·${p} + ${loA}·${loB} — ` +
            'four products, and the middle two are the ones to get rid of.',
        )
        .note('split');

      const child = (label: string, slot: number): string => {
        made++;
        const kid = `n${made}`;
        t.addNode(kid, label, spot(depth + 1, ordinal * 3 + slot, levels));
        t.addEdge(`x${made}`, id, kid);
        return kid;
      };

      t.line(6).say(`First product: the top halves, ${hiA} × ${hiB}.`).note('hi');
      const hi = kara(hiA, hiB, m, depth + 1, ordinal * 3, child('hi', 0));

      t.line(7).say(`Second product: the bottom halves, ${loA} × ${loB}.`).note('lo');
      const lo = kara(loA, loB, m, depth + 1, ordinal * 3 + 1, child('lo', 1));

      const dx = hiA - loA;
      const dy = hiB - loB;
      t.line(8)
        .say(
          `Third product: the differences. ${hiA} − ${loA} = ${dx} and ${hiB} − ${loB} = ${dy}, ` +
            `so multiply ${Math.abs(dx)} by ${Math.abs(dy)} and give the answer the sign of ` +
            `${dx} × ${dy}. Neither difference can be wider than a half, so this really is a ` +
            'third half-size problem and not a fourth full-size one.',
        )
        .note('dif');
      const raw = kara(Math.abs(dx), Math.abs(dy), m, depth + 1, ordinal * 3 + 2, child('dif', 2));
      const dif = raw * sign(dx) * sign(dy);

      const mid = hi + lo - dif;
      t.line(9)
        .say(
          `Now the identity: (${hiA} − ${loA})(${hiB} − ${loB}) = ${hiA}·${hiB} + ${loA}·${loB} ` +
            `− ${hiA}·${loB} − ${loA}·${hiB}, so the middle term is hi + lo − dif = ${hi} + ` +
            `${lo} − ${dif} = ${mid}. That is ${hiA}·${loB} + ${loA}·${hiB} exactly, bought with ` +
            'subtraction rather than with two more multiplications.',
        )
        .note('middle');

      const value = hi * p * p + mid * p + lo;
      t.line(10)
        .say(`Reassemble: ${hi}·${p * p} + ${mid}·${p} + ${lo} = ${value}, which is ${a} × ${b}.`)
        .setNodeMeta(id, '', value);
      t.visit(id);
      return value;
    };

    const answer = kara(x, y, width, 0, 0, ROOT);

    t.line(10)
      .say(
        `${x} × ${y} = ${answer}, from ${plural(mults, 'digit product')} where long ` +
          `multiplication needs ${width * width}. Every split trades four half-size products ` +
          `for three, so a number of ${width} digits costs 3^${levels} rather than 4^${levels}, ` +
          'and in general n^1.585 rather than n². The saving is not the additions — there are ' +
          'more of those — it is that the count of multiplications grows more slowly.',
      )
      .highlightNode(leaves, 'found');
    t.auxiliary('products', 'map', {
      answer,
      'digit products': mults,
      'long multiplication': width * width,
    });
    return t.finish();
  },
});
