import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { anagramGroups } from '@/algorithms/hashing/anagramGroups';
import { hashChaining, MAX_LOAD } from '@/algorithms/hashing/chaining';
import { doubleHashing, doubleScheme } from '@/algorithms/hashing/doubleHashing';
import { frequencyCount, tokenize } from '@/algorithms/hashing/frequencyCount';
import { linearProbing, linearScheme } from '@/algorithms/hashing/linearProbing';
import { MAX_OPS, parseHashOps, type HashOp } from '@/algorithms/hashing/ops';
import type { ProbeScheme } from '@/algorithms/hashing/openShared';
import { quadraticProbing, quadraticScheme } from '@/algorithms/hashing/quadraticProbing';
import { twoSum } from '@/algorithms/hashing/twoSum';
import type { HashSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'hash'>): HashSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

/** The `result` auxiliary state after each operation, in order. */
function results(trace: Trace<'hash'>): Record<string, unknown>[] {
  return trace.events
    .filter((e) => e.type === 'auxiliary' && e.name === 'result')
    .map((e) => (e.type === 'auxiliary' ? (e.state as Record<string, unknown>) : {}));
}

/** Reference chained table with the same doubling rule. */
function refChaining(m: number, ops: HashOp[]) {
  let buckets: number[][] = Array.from({ length: m }, () => []);
  let size = 0;
  const out: Record<string, unknown>[] = [];
  const insert = (key: number) => {
    const chain = buckets[key % buckets.length] ?? [];
    if (chain.includes(key)) return;
    chain.push(key);
    size++;
    if (size / buckets.length > MAX_LOAD) {
      const old = buckets.flat();
      buckets = Array.from({ length: buckets.length * 2 }, () => []);
      size = 0;
      for (const k of old) insert(k);
    }
  };
  for (const op of ops) {
    if (op.name === 'insert') {
      insert(op.key);
      out.push({ op: `insert ${op.key}` });
    } else if (op.name === 'search') {
      out.push({
        op: `search ${op.key}`,
        found: (buckets[op.key % buckets.length] ?? []).includes(op.key),
      });
    } else {
      const chain = buckets[op.key % buckets.length] ?? [];
      const i = chain.indexOf(op.key);
      if (i >= 0) {
        chain.splice(i, 1);
        size--;
      }
      out.push({ op: `delete ${op.key}`, removed: i >= 0 });
    }
  }
  return { buckets, size, out };
}

/** Reference open-addressing table mirroring the displayed OpenTable class. */
function refOpen(m: number, ops: HashOp[], scheme: ProbeScheme) {
  let slots: (number | null)[] = Array.from({ length: m }, () => null);
  let deleted: boolean[] = Array.from({ length: m }, () => false);
  let size = 0;
  const out: Record<string, unknown>[] = [];
  const rehash = () => {
    const live = slots.filter((k): k is number => k !== null);
    slots = Array.from({ length: slots.length * 2 }, () => null);
    deleted = slots.map(() => false);
    size = 0;
    for (const k of live) insert(k);
  };
  const place = (s: number, key: number) => {
    slots[s] = key;
    deleted[s] = false;
    if (++size > scheme.maxLoad * slots.length) rehash();
  };
  const insert = (key: number): void => {
    let free = -1;
    for (let i = 0; i < slots.length; i++) {
      const s = scheme.probe(key, i, slots.length);
      if (slots[s] === key) return;
      if (deleted[s] && free < 0) free = s;
      if (slots[s] === null && !deleted[s]) {
        place(free < 0 ? s : free, key);
        return;
      }
    }
    if (free >= 0) {
      place(free, key);
      return;
    }
    rehash();
    insert(key);
  };
  const find = (key: number): number | null => {
    for (let i = 0; i < slots.length; i++) {
      const s = scheme.probe(key, i, slots.length);
      if (slots[s] === key) return s;
      if (slots[s] === null && !deleted[s]) return null;
    }
    return null;
  };
  for (const op of ops) {
    if (op.name === 'insert') {
      insert(op.key);
      out.push({ op: `insert ${op.key}` });
    } else if (op.name === 'search') {
      out.push({ op: `search ${op.key}`, found: find(op.key) !== null });
    } else {
      const s = find(op.key);
      if (s !== null) {
        slots[s] = null;
        deleted[s] = true;
        size--;
      }
      out.push({ op: `delete ${op.key}`, removed: s !== null });
    }
  }
  return { slots, deleted, size, out };
}

const opsArb = fc
  .array(fc.tuple(fc.constantFrom('insert', 'search', 'delete'), fc.integer({ min: 0, max: 60 })), {
    minLength: 1,
    maxLength: MAX_OPS,
  })
  .map((list) => list.map(([name, key]) => `${name} ${key}`).join(', '));
const mArb = fc.integer({ min: 3, max: 13 });

describe('operation parser', () => {
  it('accepts commas, semicolons, and newlines and rejects malformed operations', () => {
    expect(parseHashOps('insert 1, search 2;delete 3\ninsert 4')).toEqual([
      { name: 'insert', key: 1 },
      { name: 'search', key: 2 },
      { name: 'delete', key: 3 },
      { name: 'insert', key: 4 },
    ]);
    expect(parseHashOps('')).toEqual([]);
    expect(() => parseHashOps('push 1')).toThrow(/Unknown operation/);
    expect(() => parseHashOps('insert')).toThrow(/whole number/);
    expect(() => parseHashOps('insert 1 2')).toThrow(/whole number/);
    expect(() => parseHashOps('insert -1')).toThrow(/whole number/);
    expect(() => parseHashOps('insert 1000')).toThrow(/too large/);
    expect(() =>
      parseHashOps(Array.from({ length: MAX_OPS + 1 }, () => 'insert 1').join(',')),
    ).toThrow(/At most/);
  });
});

describe('Separate chaining', () => {
  it('matches a reference table and reports every search and delete correctly', () => {
    fc.assert(
      fc.property(mArb, opsArb, (m, ops) => {
        const trace = hashChaining.run({ m, ops });
        const s = last(trace);
        const ref = refChaining(m, parseHashOps(ops));
        expect(s.capacity).toBe(ref.buckets.length);
        expect(s.size).toBe(ref.size);
        expect(s.buckets.map((b) => b.map((e) => Number(e.key)))).toEqual(ref.buckets);
        expect(results(trace)).toEqual(ref.out);
        expectValidLineReferences(hashChaining, trace);
      }),
      { numRuns: 100 },
    );
  });
});

describe.each([
  { meta: linearProbing, scheme: linearScheme },
  { meta: quadraticProbing, scheme: quadraticScheme },
  { meta: doubleHashing, scheme: doubleScheme },
])('$meta.name', ({ meta, scheme }) => {
  it('matches the reference slot by slot, including tombstones, and reports every result', () => {
    fc.assert(
      fc.property(mArb, opsArb, (m, ops) => {
        const trace = meta.run({ m, ops });
        const s = last(trace);
        const ref = refOpen(m, parseHashOps(ops), scheme);
        expect(s.capacity).toBe(ref.slots.length);
        expect(s.size).toBe(ref.size);
        expect(s.buckets.map((b) => (b[0] ? Number(b[0].key) : null))).toEqual(ref.slots);
        expect(s.tombstones).toEqual(ref.deleted);
        expect(results(trace)).toEqual(ref.out);
        expect(s.pointers).toEqual({});
        expectValidLineReferences(meta, trace);
      }),
      { numRuns: 60 },
    );
  });

  it('draws a probe sequence for every operation that touches the table', () => {
    const trace = meta.run({ m: 7, ops: 'insert 3, insert 10, search 10, delete 3, search 10' });
    const probes = trace.events.filter((e) => e.type === 'probe');
    expect(probes.length).toBeGreaterThan(5);
    const s = last(trace);
    expect(s.tombstones.filter(Boolean)).toHaveLength(1);
    expect(s.size).toBe(1);
  });
});

describe('Applications', () => {
  it('two-sum returns a pair that sums to the target, or null when none exists', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 2, maxLength: 12 }),
        fc.integer({ min: 2, max: 80 }),
        (values, target) => {
          const s = last(twoSum.run({ values, target }));
          const r = s.auxiliary.result?.state as { pair: [number, number] | null };
          const exists = values.some((a, i) => values.some((b, j) => i < j && a + b === target));
          if (r.pair === null) expect(exists).toBe(false);
          else {
            const [i, j] = r.pair;
            expect(i).toBeLessThan(j);
            expect((values[i] ?? 0) + (values[j] ?? 0)).toBe(target);
          }
        },
      ),
      { numRuns: 100 },
    );
    for (let seed = 1; seed <= 10; seed++) {
      const s = last(twoSum.run(twoSum.generateInput(seed)));
      expect((s.auxiliary.result?.state as { pair: unknown }).pair).not.toBeNull();
    }
  });

  it('anagram groups match the distinct sorted keys and every word lands in its group', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^[a-d]{1,4}$/), { minLength: 1, maxLength: 12 }),
        (words) => {
          const s = last(anagramGroups.run({ words: words.join(', ') }));
          const keys = new Set(words.map((w) => Array.from(w).sort().join('')));
          expect(s.size).toBe(keys.size);
          for (const w of words) {
            const key = Array.from(w).sort().join('');
            const entry = s.buckets.flat().find((e) => e.key === key);
            expect(String(entry?.value).split(', ')).toContain(w);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('frequency counts equal a reference and the top word is a maximum', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('a', 'b', 'c', 'dog', 'cat'), { minLength: 0, maxLength: 24 }),
        (list) => {
          const s = last(frequencyCount.run({ text: list.join(' ') }));
          const ref = new Map<string, number>();
          for (const w of list) ref.set(w, (ref.get(w) ?? 0) + 1);
          expect(new Map(s.buckets.flat().map((e) => [e.key, Number(e.value)]))).toEqual(ref);
          const top = (s.auxiliary.result?.state as { top: string | null }).top;
          if (top !== null) expect(ref.get(top)).toBe(Math.max(...ref.values()));
        },
      ),
      { numRuns: 100 },
    );
    expect(tokenize('Hello, hello! World 42')).toEqual(['hello', 'hello', 'world']);
  });
});

describe('lines and edge cases', () => {
  it('hand-built traces cover rehash, tombstone reuse, and exhausted probes with executable lines', () => {
    expectValidLineReferences(
      hashChaining,
      hashChaining.run({ m: 3, ops: 'insert 1, insert 2, insert 3, insert 4, search 4, delete 9' }),
    );
    expectValidLineReferences(
      linearProbing,
      linearProbing.run({
        m: 3,
        ops: 'insert 1, insert 4, delete 1, insert 7, insert 10, search 99, delete 99',
      }),
    );
    expectValidLineReferences(
      quadraticProbing,
      quadraticProbing.run({ m: 4, ops: 'insert 0, insert 4, insert 8, insert 12, insert 16' }),
    );
    expectValidLineReferences(
      doubleHashing,
      doubleHashing.run({ m: 3, ops: 'insert 5, insert 8, insert 11, insert 2' }),
    );
    expectValidLineReferences(twoSum, twoSum.run({ values: [1, 2], target: 9 }));
    expectValidLineReferences(anagramGroups, anagramGroups.run({ words: '' }));
    expectValidLineReferences(frequencyCount, frequencyCount.run({ text: '' }));
    expect(() => hashChaining.run({ m: 5, ops: 'jump 3' })).toThrow();
  });
});

describe('Review follow-ups', () => {
  it('a rehash triggered inside a rehash does not resume load-factor narration for the outer one', () => {
    const trace = doubleHashing.run({
      m: 3,
      ops: 'insert 99, insert 33, insert 885, insert 50, insert 13, insert 468, insert 25, insert 532, insert 150, insert 7',
    });
    const messages = trace.events.map((e) => e.message ?? '');
    let depth = 0;
    let nested = false;
    for (const m of messages) {
      if (m.startsWith('Double the table')) {
        depth++;
        if (depth > 1) nested = true;
      }
      if (m.startsWith('Rehash done')) depth--;
      if (depth > 0) expect(m.startsWith('Load factor')).toBe(false);
    }
    expect(nested).toBe(true);
    expect(depth).toBe(0);
    expectValidLineReferences(doubleHashing, trace);
  });

  it('every probe step carries its arrows with the verdict and a second tombstone is narrated', () => {
    const trace = linearProbing.run({
      m: 3,
      ops: 'insert 1, insert 4, delete 1, delete 4, insert 7',
    });
    const probes = trace.events.filter((e) => e.type === 'probe');
    expect(probes.every((e) => e.message?.startsWith('Probe ') === true)).toBe(true);
    expect(trace.events.some((e) => e.message?.includes('Another tombstone'))).toBe(true);
    const messages = trace.events.map((e) => e.message ?? '');
    expect(messages.filter((m) => m.startsWith('Probe ')).length).toBe(probes.length);
  });

  it('anagram groups keep duplicate words, as groupAnagrams would', () => {
    const s = last(anagramGroups.run({ words: 'eat, eat, tea' }));
    expect(s.size).toBe(1);
    expect(String(s.buckets.flat()[0]?.value)).toBe('eat, eat, tea');
  });
});
