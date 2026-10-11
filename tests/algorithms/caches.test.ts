import { describe, expect, it } from 'vitest';
import { generateLfuInput, lfuCache } from '@/algorithms/stackQueue/lfuCache';
import { generateLruInput, lruCache } from '@/algorithms/stackQueue/lruCache';
import { parseCacheOps, type CacheOp } from '@/algorithms/stackQueue/cacheOps';
import type {
  CompositeSnapshot,
  GridSnapshot,
  LinkedSnapshot,
  NodeValue,
  Trace,
} from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const messages = (trace: Trace): string[] =>
  trace.events.map((e) => e.message ?? '').filter((m) => m.length > 0);

function gridPanel(s: CompositeSnapshot, name: string): GridSnapshot {
  const panel = s.panels.find((p) => p.name === name);
  if (panel?.kind !== 'grid') throw new Error(`no grid panel called ${name}`);
  return panel.state;
}

function linkedPanel(s: CompositeSnapshot, name: string): LinkedSnapshot {
  const panel = s.panels.find((p) => p.name === name);
  if (panel?.kind !== 'linked') throw new Error(`no linked panel called ${name}`);
  return panel.state;
}

/** Node values from the head along `next`, which is the order the renderer draws. */
function chain(s: LinkedSnapshot): NodeValue[] {
  const out: NodeValue[] = [];
  const seen = new Set<string>();
  let id: string | null = s.pointers.head ?? null;
  while (id !== null && !seen.has(id)) {
    seen.add(id);
    const node = s.nodes[id];
    if (!node) break;
    out.push(node.value);
    id = s.next[id] ?? null;
  }
  return out;
}

/** Key → value pairs in the map panel, in whatever columns they occupy. */
function mapEntries(s: GridSnapshot): Map<number, number> {
  const out = new Map<number, number>();
  const keys = s.cells[0] ?? [];
  const values = s.cells[1] ?? [];
  keys.forEach((key, col) => {
    const value = values[col];
    if (typeof key === 'number' && typeof value === 'number') out.set(key, value);
  });
  return out;
}

function mapCounts(s: GridSnapshot): Map<number, number> {
  const out = new Map<number, number>();
  const keys = s.cells[0] ?? [];
  const counts = s.cells[2] ?? [];
  keys.forEach((key, col) => {
    const count = counts[col];
    if (typeof key === 'number' && typeof count === 'number') out.set(key, count);
  });
  return out;
}

/** Keys the run says it threw out, in order. Both pages narrate "<key> leaves". */
const evictedFrom = (trace: Trace): number[] =>
  messages(trace).flatMap((m) => {
    const match = /^(\d+) leaves/.exec(m);
    return match?.[1] === undefined ? [] : [Number(match[1])];
  });

/** How many events one composite step sends to the named panel. */
const panelEventCounts = (trace: Trace<'composite'>, name: string): number[] =>
  trace.events.flatMap((e) =>
    e.type === 'panels' ? [e.events.filter((sub) => sub.name === name).length] : [],
  );

/** Link and pointer events one step sends to the named panel: the writes the page counts. */
const panelWrites = (trace: Trace<'composite'>, name: string): number[] =>
  trace.events.map((e) =>
    e.type === 'panels'
      ? e.events.filter(
          (sub) => sub.name === name && (sub.event.type === 'link' || sub.event.type === 'pointer'),
        ).length
      : 0,
  );

/** Number words the pages narrate small counts in, so a worded bound can be compared. */
const NUMBER_WORDS = new Map<string, number>([
  ['zero', 0],
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
]);

/* -------------------------------------------------------- references */

const MISS = 'miss';

interface Reference {
  answers: (number | string)[];
  evicted: number[];
  resident: number[];
  counts: Map<number, number>;
}

/** LRU written from its definition: newest first, evict the last, and a read counts as a use. */
function referenceLru(ops: readonly CacheOp[], capacity: number): Reference {
  const store = new Map<number, number>();
  const recency: number[] = [];
  const answers: (number | string)[] = [];
  const evicted: number[] = [];
  const touch = (key: number) => {
    const at = recency.indexOf(key);
    if (at >= 0) recency.splice(at, 1);
    recency.unshift(key);
  };
  for (const op of ops) {
    if (op.name === 'get') {
      const value = store.get(op.key);
      if (value === undefined) {
        answers.push(MISS);
        continue;
      }
      answers.push(value);
      touch(op.key);
      continue;
    }
    if (!store.has(op.key) && store.size === capacity) {
      const victim = recency.pop();
      if (victim !== undefined) {
        evicted.push(victim);
        store.delete(victim);
      }
    }
    store.set(op.key, op.value ?? 0);
    touch(op.key);
  }
  return { answers, evicted, resident: [...recency], counts: new Map() };
}

/** First-in-first-out over the same workload: the same cache, without "a read is a use". */
function referenceFifo(ops: readonly CacheOp[], capacity: number): number[] {
  const store = new Set<number>();
  const arrival: number[] = [];
  const evicted: number[] = [];
  for (const op of ops) {
    if (op.name === 'get') continue;
    if (!store.has(op.key) && store.size === capacity) {
      const victim = arrival.shift();
      if (victim !== undefined) {
        evicted.push(victim);
        store.delete(victim);
      }
    }
    if (!store.has(op.key)) arrival.push(op.key);
    store.add(op.key);
  }
  return evicted;
}

/**
 * What one move-to-front costs on a doubly linked list with head and tail pointers, straight
 * from the definition of the move: a node already at the head costs nothing; a node in the
 * middle costs three writes — its neighbours joined to each other, its own next link, and the
 * head pointer; the tail costs four, because the tail pointer has to move as well.
 */
function moveToFrontWrites(recency: readonly number[], key: number): number {
  const at = recency.indexOf(key);
  if (at <= 0) return 0;
  return at === recency.length - 1 ? 4 : 3;
}

/** The most a move-to-front can cost, over every position of every list length. */
function worstMoveToFrontWrites(): number {
  let worst = 0;
  for (let length = 1; length <= 6; length++) {
    const recency = Array.from({ length }, (_, i) => i);
    for (const key of recency) worst = Math.max(worst, moveToFrontWrites(recency, key));
  }
  return worst;
}

/**
 * The list writes every hitting `get` pays, on the same newest-first recency model as
 * `referenceLru` — kept apart from it because this is the cost of each step rather than the
 * outcome of the run.
 */
function referenceHitWrites(ops: readonly CacheOp[], capacity: number): number[] {
  const store = new Set<number>();
  const recency: number[] = [];
  const writes: number[] = [];
  const touch = (key: number) => {
    const at = recency.indexOf(key);
    if (at >= 0) recency.splice(at, 1);
    recency.unshift(key);
  };
  for (const op of ops) {
    if (op.name === 'get') {
      if (!store.has(op.key)) continue;
      writes.push(moveToFrontWrites(recency, op.key));
      touch(op.key);
      continue;
    }
    if (!store.has(op.key) && store.size === capacity) {
      const victim = recency.pop();
      if (victim !== undefined) store.delete(victim);
    }
    store.add(op.key);
    touch(op.key);
  }
  return writes;
}

interface Entry {
  value: number;
  count: number;
  used: number;
}

/**
 * LFU written from its definition: the lowest use count goes, and among equal counts the one
 * whose last use is oldest. `newestTieBreak` settles the tie the wrong way round, for contrast.
 */
function referenceLfu(
  ops: readonly CacheOp[],
  capacity: number,
  newestTieBreak = false,
): Reference {
  const store = new Map<number, Entry>();
  const answers: (number | string)[] = [];
  const evicted: number[] = [];
  let clock = 0;
  for (const op of ops) {
    const held = store.get(op.key);
    if (op.name === 'get') {
      if (!held) {
        answers.push(MISS);
        continue;
      }
      answers.push(held.value);
      store.set(op.key, { value: held.value, count: held.count + 1, used: clock++ });
      continue;
    }
    if (held) {
      store.set(op.key, { value: op.value ?? 0, count: held.count + 1, used: clock++ });
      continue;
    }
    if (store.size === capacity) {
      const entries = [...store.entries()];
      const lowest = Math.min(...entries.map(([, e]) => e.count));
      const tied = entries.filter(([, e]) => e.count === lowest);
      const chosen = tied.reduce((a, b) =>
        newestTieBreak ? (a[1].used >= b[1].used ? a : b) : a[1].used <= b[1].used ? a : b,
      );
      evicted.push(chosen[0]);
      store.delete(chosen[0]);
    }
    store.set(op.key, { value: op.value ?? 0, count: 1, used: clock++ });
  }
  // Eviction order: lowest count first, oldest use first inside a count.
  const resident = [...store.entries()]
    .sort((a, b) => a[1].count - b[1].count || a[1].used - b[1].used)
    .map(([key]) => key);
  return {
    answers,
    evicted,
    resident,
    counts: new Map([...store.entries()].map(([key, e]) => [key, e.count])),
  };
}

/* --------------------------------------------------------------- LRU */

describe('LRU cache', () => {
  it('matches a plain LRU on generated and default input', () => {
    const inputs = [
      {
        capacity: 3,
        ops: 'put 1 10, put 2 20, put 3 30, get 1, put 4 40, get 2, get 3, put 5 50, get 1',
      },
      ...Array.from({ length: 5 }, (_, i) => generateLruInput(i + 1)),
    ];
    for (const input of inputs) {
      const ops = parseCacheOps(input.ops);
      const expected = referenceLru(ops, input.capacity);
      const trace = lruCache.run(input);
      const snapshot = lastOf(trace);
      expect(chain(linkedPanel(snapshot, 'list')), input.ops).toEqual(expected.resident);
      expect(evictedFrom(trace), input.ops).toEqual(expected.evicted);
      const held = mapEntries(gridPanel(snapshot, 'map'));
      expect([...held.keys()].sort((a, b) => a - b)).toEqual(
        [...expected.resident].sort((a, b) => a - b),
      );
      const said = messages(trace);
      // Every hit narrates the value it returned, so the answers are on screen as well as in state.
      const hits = expected.answers.filter((a) => a !== MISS);
      const reported = said.flatMap((m) => {
        const match = /^get\((\d+)\) hits: .* the value (\d+) costs/.exec(m);
        return match?.[2] === undefined ? [] : [Number(match[2])];
      });
      expect(reported).toEqual(hits);
    }
  });

  /**
   * Evicting anything other than the tail leaves every returned value plausible, so the check
   * has to be the identity of the victim on a workload where LRU and FIFO disagree.
   */
  it('evicts the least recently used entry, which a read can change', () => {
    for (let seed = 0; seed <= 7; seed++) {
      const input = generateLruInput(seed);
      const ops = parseCacheOps(input.ops);
      const lru = referenceLru(ops, input.capacity);
      const fifo = referenceFifo(ops, input.capacity);
      expect(lru.evicted.length, `seed ${seed} evicts`).toBeGreaterThanOrEqual(2);
      expect(lru.answers.filter((a) => a !== MISS).length).toBeGreaterThanOrEqual(2);
      expect(lru.evicted, `seed ${seed} differs from FIFO`).not.toEqual(fifo);
      expect(evictedFrom(lruCache.run(input))).toEqual(lru.evicted);
    }
    // The pinned default: reading key 1 saves it, so 2 goes and the oldest arrival stays.
    const input = {
      capacity: 3,
      ops: 'put 1 10, put 2 20, put 3 30, get 1, put 4 40, get 2, get 3, put 5 50, get 1',
    };
    expect(evictedFrom(lruCache.run(input))).toEqual([2, 1]);
    expect(referenceFifo(parseCacheOps(input.ops), 3)).toEqual([1, 2]);
  });

  it('does a constant amount of list work per operation, whatever the capacity', () => {
    const ops =
      'put 1 10, put 2 20, put 3 30, put 4 40, get 1, put 5 50, get 3, put 6 60, get 2, put 7 70, get 7';
    for (const capacity of [2, 5]) {
      const counts = panelEventCounts(lruCache.run({ capacity, ops }), 'list');
      expect(Math.max(...counts), `capacity ${capacity}`).toBeLessThanOrEqual(8);
    }
  });

  /**
   * The move-to-front sentence stated the middle-node figure as if it held everywhere — "three
   * pointer writes, no matter how long the list is" — while reading the tail costs four, the
   * tail pointer included. The page's own closing line already said "at most 4 pointer writes",
   * so one trace said both. Every figure here is counted from the definition of the move rather
   * than read off the page, so a sentence that restates the page's own number cannot pass.
   */
  it('bounds a move-to-front by the writes it makes, in the step and in the summary', () => {
    const worst = worstMoveToFrontWrites();
    const costs: number[] = [];
    // Seeds 1 and 4 read a key sitting at the tail, the only shape that costs `worst`, and seed
    // 1 also reads one from the middle. Seed 9 holds two entries and every hit of it is already
    // at the head, so the sentence never appears there and pinning on it would prove nothing.
    const inputs = [
      generateLruInput(1),
      generateLruInput(4),
      { capacity: 3, ops: 'put 1 10, put 2 20, get 1' },
    ];
    for (const input of inputs) {
      const where = `capacity ${input.capacity}: ${input.ops}`;
      const trace = lruCache.run(input);
      const writes = panelWrites(trace, 'list');
      const expected = referenceHitWrites(parseCacheOps(input.ops), input.capacity).filter(
        (w) => w > 0,
      );
      const moves = trace.events.flatMap((e, i) =>
        (e.message ?? '').includes('unlinked and pushed to the head')
          ? [[i, e.message ?? ''] as const]
          : [],
      );
      expect(moves.length, `${where}: no move-to-front step`).toBeGreaterThan(0);
      // Step by step, what the page wrote against what the move costs.
      expect(
        moves.map(([i]) => writes[i]),
        where,
      ).toEqual(expected);
      // Every occurrence of the sentence, not just the first: the branch fires on each hit that
      // is not already at the head, and a bound is only worth stating if it is the real one.
      for (const [, message] of moves) {
        const match = /at most (\w+)/.exec(message);
        expect(match, `${where}: no bound in "${message}"`).not.toBeNull();
        const stated = NUMBER_WORDS.get(match?.[1] ?? '') ?? Number(match?.[1]);
        expect(stated, `${where}: "${message}"`).toBe(worst);
      }
      // "Every operation cost one map lookup and at most N pointer writes" has to hold for
      // every step of the run, puts and evictions included, and quote the same bound.
      const closing = messages(trace).at(-1) ?? '';
      const summary = /at most (\d+) pointer write/.exec(closing);
      expect(summary, `${where}: no bound in "${closing}"`).not.toBeNull();
      expect(Number(summary?.[1]), where).toBe(worst);
      expect(Math.max(...writes), `${where}: a step beyond the stated bound`).toBeLessThanOrEqual(
        worst,
      );
      costs.push(...expected);
    }
    // A bound, not a constant: the inputs have to reach both shapes of the move, or "three"
    // would have been true wherever it appeared and nothing above would have noticed.
    expect(Math.max(...costs), 'no move off the tail').toBe(worst);
    expect(costs, 'no move out of the middle').toContain(worst - 1);
  });
});

/* --------------------------------------------------------------- LFU */

describe('LFU cache', () => {
  it('matches a plain LFU on generated and default input', () => {
    const inputs = [
      {
        capacity: 3,
        ops: 'put 1 10, put 2 20, put 3 30, get 3, put 4 40, get 1, get 2, put 5 50, get 4, get 3',
      },
      ...Array.from({ length: 5 }, (_, i) => generateLfuInput(i + 1)),
    ];
    for (const input of inputs) {
      const ops = parseCacheOps(input.ops);
      const expected = referenceLfu(ops, input.capacity);
      const trace = lfuCache.run(input);
      const snapshot = lastOf(trace);
      expect(evictedFrom(trace), input.ops).toEqual(expected.evicted);
      expect(mapCounts(gridPanel(snapshot, 'map')), input.ops).toEqual(expected.counts);
      expect(chain(linkedPanel(snapshot, 'order')), input.ops).toEqual(
        expected.resident.map((key) => `${key}:${expected.counts.get(key) ?? 0}`),
      );
      const reported = messages(trace).flatMap((m) => {
        const match = /^get\((\d+)\) returns (\d+)/.exec(m);
        return match?.[2] === undefined ? [] : [Number(match[2])];
      });
      expect(reported).toEqual(expected.answers.filter((a) => a !== MISS));
    }
  });

  /**
   * The tie inside the lowest count is the only place LFU differs from "evict any least-used
   * entry". Settling it by newest use returns exactly the same values and keeps a different set.
   */
  it('breaks a tie on the lowest count by oldest use, and shows it happening', () => {
    for (let seed = 0; seed <= 7; seed++) {
      const input = generateLfuInput(seed);
      const ops = parseCacheOps(input.ops);
      const oldest = referenceLfu(ops, input.capacity);
      const newest = referenceLfu(ops, input.capacity, true);
      expect(oldest.evicted.length, `seed ${seed} evicts`).toBeGreaterThanOrEqual(2);
      expect(oldest.evicted, `seed ${seed} tie-break matters`).not.toEqual(newest.evicted);
      const trace = lfuCache.run(input);
      expect(evictedFrom(trace)).toEqual(oldest.evicted);
      expect(
        messages(trace).some((m) => m.includes('The tie goes to the one used')),
        `seed ${seed} narrates a tie`,
      ).toBe(true);
    }
    // The pinned default: 1 and 2 are both on a count of 1, and 1 was used first.
    const input = {
      capacity: 3,
      ops: 'put 1 10, put 2 20, put 3 30, get 3, put 4 40, get 1, get 2, put 5 50, get 4, get 3',
    };
    expect(evictedFrom(lfuCache.run(input))).toEqual([1, 4]);
    expect(referenceLfu(parseCacheOps(input.ops), 3, true).evicted).toEqual([2, 4]);
  });

  it('counts every use, including a put over an existing key', () => {
    const trace = lfuCache.run({ capacity: 2, ops: 'put 1 10, put 1 11, put 2 20, put 3 30' });
    const counts = mapCounts(gridPanel(lastOf(trace), 'map'));
    // 1 was used twice, so 2 (used once, and later) is the one that goes.
    expect(counts.get(1)).toBe(2);
    expect(evictedFrom(trace)).toEqual([2]);
  });

  it('does a constant amount of list work per operation, whatever the capacity', () => {
    const ops =
      'put 1 10, put 2 20, put 3 30, put 4 40, get 1, put 5 50, get 3, put 6 60, get 2, put 7 70, get 7';
    for (const capacity of [2, 5]) {
      const counts = panelEventCounts(lfuCache.run({ capacity, ops }), 'order');
      expect(Math.max(...counts), `capacity ${capacity}`).toBeLessThanOrEqual(8);
    }
  });
});

/* ------------------------------------------------- shared page invariants */

describe('cache pages', () => {
  it('reference real source lines and run deterministically', () => {
    for (const meta of [lruCache, lfuCache]) {
      for (let seed = 1; seed <= 5; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        expect(meta.run(input)).toEqual(trace);
      }
    }
  });

  it('rejects malformed operation lists with a readable message', () => {
    expect(() => lruCache.run({ capacity: 3, ops: 'pop 1' })).toThrow(/use get or put/);
    expect(() => lruCache.run({ capacity: 3, ops: 'put 1' })).toThrow(/needs a key and a value/);
    expect(() => lfuCache.run({ capacity: 3, ops: 'get 1 2' })).toThrow(/nothing else/);
    expect(() => lfuCache.run({ capacity: 3, ops: '' })).toThrow(/at least one operation/i);
  });
});
