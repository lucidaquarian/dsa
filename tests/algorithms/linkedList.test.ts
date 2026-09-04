import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { listInsert } from '@/algorithms/linkedList/insert';
import { listRemove } from '@/algorithms/linkedList/remove';
import { listReverse } from '@/algorithms/linkedList/reverse';
import { listSearch } from '@/algorithms/linkedList/search';
import { listTraverse } from '@/algorithms/linkedList/traverse';
import { chainFrom } from '@/engine/reducers/linked';
import type { AlgorithmMeta } from '@/engine/registry';
import type { LinkedSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

function last(trace: Trace<'linked'>): LinkedSnapshot {
  return trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
}

function finalValues(trace: Trace<'linked'>): number[] {
  const s = last(trace);
  return chainFrom(s, s.pointers.head).map((id) => Number(s.nodes[id]?.value));
}

/** Invariants that must hold in every snapshot of a list trace. */
function expectListInvariants(trace: Trace<'linked'>): void {
  for (const s of [trace.initial, ...trace.snapshots]) {
    const chain = chainFrom(s, s.pointers.head);
    expect(new Set(chain).size).toBe(chain.length);
    for (const id of Object.values(s.pointers)) expect(s.nodes[id]).toBeDefined();
    for (const to of Object.values(s.next)) if (to !== null) expect(s.nodes[to]).toBeDefined();
  }
  const s = last(trace);
  const chain = chainFrom(s, s.pointers.head);
  if (chain.length > 0) expect(s.pointers.tail).toBe(chain[chain.length - 1]);
  else expect(s.pointers.tail).toBeUndefined();
}

const values = fc.array(fc.integer({ min: 1, max: 99 }), { maxLength: 10 });

function describeList<I>(
  meta: AlgorithmMeta<'linked', I>,
  cases: { name: string; arb: fc.Arbitrary<I>; expected: (i: I) => number[] },
) {
  describe(meta.name, () => {
    it('produces the reference list for seeded inputs', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expect(finalValues(trace)).toEqual(cases.expected(input));
        expectListInvariants(trace);
      }
    });
    it(`produces the reference list for arbitrary inputs (${cases.name})`, () => {
      fc.assert(
        fc.property(cases.arb, (input) => {
          const trace = meta.run(input);
          expect(finalValues(trace)).toEqual(cases.expected(input));
          expectListInvariants(trace);
        }),
        { numRuns: 200 },
      );
    });
    it('references only real, executable source lines', () => {
      expectValidLineReferences(meta, meta.run(meta.generateInput(2)));
      expectValidLineReferences(meta, meta.run(meta.generateInput(7)));
    });
    it('is deterministic', () => {
      const input = meta.generateInput(4);
      expect(meta.run(input)).toEqual(meta.run(input));
    });
  });
}

describeList(listTraverse, {
  name: 'values',
  arb: values.map((v) => ({ values: v })),
  expected: (i) => i.values,
});
describeList(listReverse, {
  name: 'values',
  arb: values.map((v) => ({ values: v })),
  expected: (i) => [...i.values].reverse(),
});
describeList(listSearch, {
  name: 'values+value',
  arb: fc
    .tuple(values, fc.integer({ min: 1, max: 99 }))
    .map(([v, value]) => ({ values: v, value })),
  expected: (i) => i.values,
});
describeList(listRemove, {
  name: 'values+value',
  arb: fc
    .tuple(values, fc.integer({ min: 1, max: 99 }))
    .map(([v, value]) => ({ values: v, value })),
  expected: (i) => {
    const k = i.values.indexOf(i.value);
    return k < 0 ? i.values : [...i.values.slice(0, k), ...i.values.slice(k + 1)];
  },
});
describeList(listInsert, {
  name: 'values+value+position+index',
  arb: fc
    .tuple(
      values,
      fc.integer({ min: 1, max: 99 }),
      fc.constantFrom('head', 'tail', 'index'),
      fc.integer({ min: 0, max: 12 }),
    )
    .map(([v, value, position, index]) => ({ values: v, value, position, index })),
  expected: (i) => {
    const out = i.values.slice();
    if (i.position === 'head') out.unshift(i.value);
    else if (i.position === 'tail') out.push(i.value);
    else out.splice(Math.min(i.index, out.length), 0, i.value);
    return out;
  },
});

describe('linked list traces', () => {
  it('traverse visits every node in order and records the output', () => {
    const trace = listTraverse.run({ values: [4, 5, 6] });
    expect(last(trace).visited).toEqual(['n0', 'n1', 'n2']);
    expect(last(trace).auxiliary.out?.state).toEqual([4, 5, 6]);
  });

  it('search marks the hit as found and misses as error', () => {
    const hit = last(listSearch.run({ values: [1, 2, 3], value: 2 }));
    expect(hit.highlights.find((h) => h.style === 'found')?.ids).toEqual(['n1']);
    const miss = last(listSearch.run({ values: [1, 2, 3], value: 9 }));
    expect(miss.highlights.find((h) => h.style === 'error')?.ids).toEqual(['n0', 'n1', 'n2']);
  });

  it('delete removes the node object, not just the link', () => {
    const trace = listRemove.run({ values: [1, 2, 3], value: 2 });
    expect(Object.keys(last(trace).nodes)).toEqual(['n0', 'n2']);
    expect(trace.events.some((e) => e.type === 'deleteNode')).toBe(true);
  });

  it('reverse keeps the original layout while flipping links, then releases it', () => {
    const trace = listReverse.run({ values: [1, 2, 3] });
    const mid = trace.snapshots[Math.floor(trace.snapshots.length / 2)];
    expect(mid?.layout).toEqual(['n0', 'n1', 'n2']);
    expect(last(trace).layout).toBeNull();
    expect(last(trace).pointers).toEqual({ head: 'n2', tail: 'n0' });
  });

  it('insert creates a detached node first, then links it in', () => {
    const trace = listInsert.run({ values: [1, 3], value: 2, position: 'index', index: 1 });
    const created = trace.events.findIndex((e) => e.type === 'createNode');
    const after = trace.snapshots[created];
    expect(after && chainFrom(after, after.pointers.head)).toEqual(['n0', 'n1']);
    expect(finalValues(trace)).toEqual([1, 2, 3]);
  });

  it('is registered as the linked-list category, after the plain-array ones', () => {
    const order = registry.byCategory().map((g) => g.category);
    expect(order).toContain('linked-list');
    expect(order.indexOf('linked-list')).toBeGreaterThan(order.indexOf('searching'));
  });
});
