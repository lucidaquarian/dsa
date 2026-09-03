import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { balancedBrackets, generateBrackets } from '@/algorithms/stackQueue/balancedBrackets';
import { dequeOperations } from '@/algorithms/stackQueue/deque';
import { formatOps, generateOps, parseOps, type Op } from '@/algorithms/stackQueue/ops';
import { queueOperations } from '@/algorithms/stackQueue/queue';
import { stackOperations } from '@/algorithms/stackQueue/stack';
import { chainFrom, ROOT_POINTER } from '@/engine/reducers/linked';
import type { LinkedSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

function last(trace: Trace<'linked'>): LinkedSnapshot {
  return trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
}
function contents(s: LinkedSnapshot): (number | string)[] {
  return chainFrom(s, s.pointers[ROOT_POINTER[s.mode]]).map((id) => s.nodes[id]?.value ?? '');
}
function output(s: LinkedSnapshot): unknown {
  return s.auxiliary.output?.state;
}

/** Reference simulations on plain arrays. */
function simulate(ops: Op[], kind: 'stack' | 'queue' | 'deque') {
  const items: number[] = [];
  const out: (number | 'empty')[] = [];
  for (const op of ops) {
    const v = op.value ?? 0;
    switch (op.name) {
      case 'push':
        items.unshift(v);
        break;
      case 'enqueue':
      case 'push-back':
        items.push(v);
        break;
      case 'push-front':
        items.unshift(v);
        break;
      case 'pop':
      case 'dequeue':
      case 'pop-front':
        out.push(items.length ? (items.shift() ?? 0) : 'empty');
        break;
      case 'pop-back':
        out.push(items.length ? (items.pop() ?? 0) : 'empty');
        break;
      case 'peek':
        out.push(items.length ? (items[0] ?? 0) : 'empty');
        break;
      default:
        throw new Error(`unexpected ${op.name} for ${kind}`);
    }
  }
  return { items, out };
}

const value = fc.integer({ min: 1, max: 99 });
const opArb = (adders: string[], removers: string[]) =>
  fc.array(
    fc.oneof(
      fc.tuple(fc.constantFrom(...adders), value).map(([name, v]) => ({ name, value: v })),
      fc.constantFrom(...removers).map((name) => ({ name })),
    ),
    { minLength: 1, maxLength: 12 },
  );

describe('parseOps', () => {
  it('parses names and values, ignoring case and spacing', () => {
    expect(parseOps('Push 3 , pop,PEEK', ['push', 'pop', 'peek'], ['push'])).toEqual([
      { name: 'push', value: 3 },
      { name: 'pop' },
      { name: 'peek' },
    ]);
  });
  it('rejects unknown ops, missing values, and stray values', () => {
    expect(() => parseOps('shove 3', ['push'], ['push'])).toThrow(/Unknown operation/);
    expect(() => parseOps('push', ['push'], ['push'])).toThrow(/needs exactly one integer/);
    expect(() => parseOps('push x', ['push'], ['push'])).toThrow(/needs exactly one integer/);
    expect(() => parseOps('push 3 4', ['push'], ['push'])).toThrow(/needs exactly one integer/);
    expect(() => parseOps('pop 3', ['pop'], [])).toThrow(/takes no value/);
    expect(() => parseOps('  ', ['pop'], [])).toThrow(/at least one/);
  });
  it('round-trips formatted generated ops', () => {
    const ops = generateOps(3, ['push'], ['pop', 'peek']);
    expect(parseOps(formatOps(ops), ['push', 'pop', 'peek'], ['push'])).toEqual(ops);
  });
});

describe.each([
  {
    meta: stackOperations,
    kind: 'stack' as const,
    adders: ['push'],
    removers: ['pop', 'peek'],
    withValue: ['push'],
  },
  {
    meta: queueOperations,
    kind: 'queue' as const,
    adders: ['enqueue'],
    removers: ['dequeue', 'peek'],
    withValue: ['enqueue'],
  },
  {
    meta: dequeOperations,
    kind: 'deque' as const,
    adders: ['push-front', 'push-back'],
    removers: ['pop-front', 'pop-back'],
    withValue: ['push-front', 'push-back'],
  },
])('$meta.name', ({ meta, kind, adders, removers, withValue }) => {
  const allowed = [...adders, ...removers];
  it('matches the reference simulation for seeded inputs', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const input = meta.generateInput(seed);
      const ops = parseOps(input.ops, allowed, withValue);
      const trace = meta.run(input);
      const ref = simulate(ops, kind);
      expect(contents(last(trace))).toEqual(ref.items);
      expect(output(last(trace))).toEqual(ref.out);
    }
  });
  it('matches the reference simulation for arbitrary op lists (property)', () => {
    fc.assert(
      fc.property(opArb(adders, removers), (ops) => {
        const trace = meta.run({ ops: formatOps(ops) });
        const ref = simulate(ops, kind);
        expect(contents(last(trace))).toEqual(ref.items);
        expect(output(last(trace))).toEqual(ref.out);
      }),
      { numRuns: 200 },
    );
  });
  it('keeps every pointer on an existing node, and both ends consistent at the end', () => {
    const trace = meta.run(meta.generateInput(5));
    for (const s of [trace.initial, ...trace.snapshots]) {
      for (const id of Object.values(s.pointers)) expect(s.nodes[id]).toBeDefined();
    }
    const s = last(trace);
    const chain = chainFrom(s, s.pointers[ROOT_POINTER[s.mode]]);
    if (s.mode === 'queue') expect(s.pointers.rear).toBe(chain[chain.length - 1]);
    expect(Object.keys(s.nodes).sort()).toEqual([...chain].sort());
  });
  it('references only real, executable source lines', () => {
    expectValidLineReferences(meta, meta.run(meta.generateInput(1)));
    expectValidLineReferences(meta, meta.run({ ops: formatOps([{ name: removers[0] ?? 'pop' }]) }));
  });
  it('surfaces a parse error for bad input', () => {
    expect(() => meta.run({ ops: 'frobnicate' })).toThrow(/Unknown operation/);
  });
});

function referenceBalanced(s: string): boolean {
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: string[] = [];
  for (const ch of s) {
    if ('([{'.includes(ch)) stack.push(ch);
    else if (')]}'.includes(ch) && (stack.length === 0 || stack.pop() !== pairs[ch])) return false;
  }
  return stack.length === 0;
}

describe('Balanced brackets', () => {
  const result = (expression: string) =>
    (last(balancedBrackets.run({ expression })).auxiliary.result?.state as { balanced: boolean })
      .balanced;

  it('matches the reference for seeded inputs, with both outcomes present', () => {
    let balanced = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { expression } = balancedBrackets.generateInput(seed);
      expect(result(expression)).toBe(referenceBalanced(expression));
      if (referenceBalanced(expression)) balanced++;
    }
    expect(balanced).toBeGreaterThan(5);
    expect(balanced).toBeLessThan(40);
  });

  it('matches the reference for arbitrary bracket strings (property)', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: fc.constantFrom('(', ')', '[', ']', '{', '}', 'a'), maxLength: 16 }),
        (s) => {
          expect(result(s)).toBe(referenceBalanced(s));
        },
      ),
      { numRuns: 300 },
    );
  });

  it('generates strings of the requested length', () => {
    expect(generateBrackets(9, 12)).toHaveLength(12);
  });

  it('references only real, executable source lines on every path', () => {
    for (const e of ['{[()]}', '(]', '((', ')', 'a(b)c']) {
      expectValidLineReferences(balancedBrackets, balancedBrackets.run({ expression: e }));
    }
  });

  it('empties the stack on a balanced input and flags mismatches in place', () => {
    expect(last(balancedBrackets.run({ expression: '([])' })).nodes).toEqual({});
    const bad = last(balancedBrackets.run({ expression: '(]' }));
    expect(bad.highlights.find((h) => h.style === 'error')?.ids).toHaveLength(1);
  });
});

describe('registry', () => {
  it('lists the stack-queue category after linked lists', () => {
    expect(
      registry
        .byCategory()
        .map((g) => g.category)
        .slice(0, 4),
    ).toEqual(['sorting', 'searching', 'linked-list', 'stack-queue']);
  });
});
