import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import {
  cacheSchema,
  clampCapacity,
  formatCacheOps,
  parseCacheOps,
  type CacheInput,
  type CacheOp,
} from './cacheOps';

const source = `class LFUCache {
  map = new Map<number, Entry>();       // key -> value, count, and its node
  buckets = new Map<number, List>();    // count -> its entries, oldest use first
  minCount = 0;
  get(key: number): number {
    const e = this.map.get(key);
    if (!e) return -1;
    this.bump(e);                       // a read is a use: the count goes up
    return e.value;
  }
  put(key: number, value: number): void {
    const found = this.map.get(key);
    if (found) { found.value = value; this.bump(found); return; }
    if (this.map.size === this.capacity) {
      const victim = this.buckets.get(this.minCount).front();
      this.map.delete(victim.key);      // lowest count, and inside it the oldest use
      this.buckets.get(this.minCount).remove(victim);
    }
    this.map.set(key, new Entry(key, value, 1));
    this.buckets.get(1).pushBack(this.map.get(key));
    this.minCount = 1;                  // a brand new entry has the lowest count there is
  }
  bump(e: Entry): void {
    this.buckets.get(e.count).remove(e);
    if (this.buckets.get(e.count).empty() && this.minCount === e.count) this.minCount++;
    this.buckets.get(++e.count).pushBack(e);   // newest inside its new count
  }
}
`;

const L = {
  lookup: 6,
  miss: 7,
  bump: 8,
  hit: 9,
  find: 12,
  update: 13,
  victim: 15,
  evictMap: 16,
  evictList: 17,
  insert: 19,
  bucket: 20,
  reset: 21,
  remove: 24,
  minUp: 25,
  push: 26,
};

const MAP = 'map';
const ORDER = 'order';
const MISS = -1;

export interface LfuOutcome {
  results: number[];
  evicted: number[];
  hits: number;
  /** Evictions where more than one key shared the lowest count, so the tie decided the victim. */
  tieBreaks: number;
}

interface Held {
  value: number;
  count: number;
  /** Rank of the last use, so ties inside a count are settled by age. */
  used: number;
}

/** LFU from the definition: lowest count wins, and inside a count the oldest use goes first. */
export function simulateLfu(ops: readonly CacheOp[], capacity: number): LfuOutcome {
  const store = new Map<number, Held>();
  const results: number[] = [];
  const evicted: number[] = [];
  let hits = 0;
  let tieBreaks = 0;
  let clock = 0;

  const victimOf = (): { key: number; tied: boolean } | null => {
    const entries = [...store.entries()];
    if (entries.length === 0) return null;
    const lowest = Math.min(...entries.map(([, held]) => held.count));
    const atLowest = entries.filter(([, held]) => held.count === lowest);
    const oldest = atLowest.reduce((a, b) => (a[1].used <= b[1].used ? a : b));
    return { key: oldest[0], tied: atLowest.length > 1 };
  };

  for (const op of ops) {
    if (op.name === 'get') {
      const held = store.get(op.key);
      if (!held) {
        results.push(MISS);
        continue;
      }
      hits++;
      results.push(held.value);
      store.set(op.key, { value: held.value, count: held.count + 1, used: clock++ });
      continue;
    }
    const existing = store.get(op.key);
    if (existing) {
      store.set(op.key, { value: op.value ?? 0, count: existing.count + 1, used: clock++ });
      continue;
    }
    if (store.size === capacity) {
      const victim = victimOf();
      if (victim) {
        evicted.push(victim.key);
        if (victim.tied) tieBreaks++;
        store.delete(victim.key);
      }
    }
    store.set(op.key, { value: op.value ?? 0, count: 1, used: clock++ });
  }
  return { results, evicted, hits, tieBreaks };
}

/** Evictions if ties inside the lowest count went to the newest use instead of the oldest. */
export function evictionsWithMruTieBreak(ops: readonly CacheOp[], capacity: number): number[] {
  const store = new Map<number, Held>();
  const evicted: number[] = [];
  let clock = 0;
  for (const op of ops) {
    const held = store.get(op.key);
    if (op.name === 'get') {
      if (held) store.set(op.key, { value: held.value, count: held.count + 1, used: clock++ });
      continue;
    }
    if (held) {
      store.set(op.key, { value: op.value ?? 0, count: held.count + 1, used: clock++ });
      continue;
    }
    if (store.size === capacity) {
      let best: { key: number; held: Held } | null = null;
      for (const [key, entry] of store) {
        if (best === null || entry.count < best.held.count) best = { key, held: entry };
        else if (entry.count === best.held.count && entry.used > best.held.used) {
          best = { key, held: entry };
        }
      }
      if (best) {
        evicted.push(best.key);
        store.delete(best.key);
      }
    }
    store.set(op.key, { value: op.value ?? 0, count: 1, used: clock++ });
  }
  return evicted;
}

const DEFAULT_CAPACITY = 3;
const DEFAULT_OPS =
  'put 1 10, put 2 20, put 3 30, get 3, put 4 40, get 1, get 2, put 5 50, get 4, get 3';

/**
 * A workload where at least one eviction is decided by the tie inside the lowest count, and where
 * settling that tie the other way would have thrown out a different key. Without it the page never
 * shows the half of LFU that differs from every other policy.
 */
export function generateLfuInput(seed: number): CacheInput {
  const rng = createRng(seed);
  const capacity = rng.int(2, 4);
  for (let attempt = 0; attempt < 300; attempt++) {
    const ops: CacheOp[] = [];
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) {
      const read = seen.length > 0 && rng.next() < 0.45;
      const last = ops[ops.length - 1];
      if (read) {
        ops.push({ name: 'get', key: seen[rng.int(0, seen.length - 1)] ?? 1 });
      } else {
        // Repeating the same put back to back reads as a typo and teaches nothing.
        let key = rng.int(1, 6);
        if (last?.key === key) key = (key % 6) + 1;
        ops.push({ name: 'put', key, value: key * 10 });
        if (!seen.includes(key)) seen.push(key);
      }
    }
    const outcome = simulateLfu(ops, capacity);
    const mru = evictionsWithMruTieBreak(ops, capacity);
    if (
      outcome.evicted.length >= 2 &&
      outcome.hits >= 2 &&
      outcome.tieBreaks >= 1 &&
      outcome.evicted.join(',') !== mru.join(',')
    ) {
      return { capacity, ops: formatCacheOps(ops) };
    }
  }
  return { capacity: DEFAULT_CAPACITY, ops: DEFAULT_OPS };
}

export const lfuCache = defineAlgorithm({
  id: 'lfu-cache',
  name: 'LFU cache',
  category: 'stack-queue',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(capacity)' },
  tags: ['cache', 'frequency', 'eviction', 'tie-break', 'constant-time'],
  source: { ts: source },
  inputSchema: cacheSchema(DEFAULT_CAPACITY, DEFAULT_OPS),
  generateInput: (seed) => generateLfuInput(seed),
  run(input: CacheInput) {
    const capacity = clampCapacity(input.capacity);
    const ops = parseCacheOps(input.ops);
    const t = CompositeTracer.of(
      [
        {
          name: MAP,
          kind: 'grid',
          title: 'Hash map: key → value and use count',
          state: createGridSnapshot(3, capacity, { rowLabels: ['key', 'val', 'cnt'] }),
        },
        {
          name: ORDER,
          kind: 'linked',
          title: 'Eviction order (key:count): lowest count first, ties oldest use first',
          state: createLinkedSnapshot([], { mode: 'list', doubly: true, idPrefix: 'f' }),
        },
      ],
      { direction: 'column', weights: [1, 1] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: MAP, kind: 'grid', event });
    const l = (event: EventMap['linked']): PanelEvent => ({ name: ORDER, kind: 'linked', event });

    const column = new Map<number, number>();
    const value = new Map<number, number>();
    const count = new Map<number, number>();
    const nodeOf = new Map<number, string>();
    const keyOf = new Map<string, number>();
    // Eviction order, front first. Real code keeps one list per count and a `minCount`; this
    // array is the same sequence flattened, and every move below is a constant number of links.
    let order: string[] = [];
    let counter = 0;
    const results: (number | 'miss')[] = [];
    const evicted: number[] = [];
    let hits = 0;
    let misses = 0;
    let ties = 0;

    const freeColumn = (): number => {
      const used = new Set(column.values());
      for (let c = 0; c < capacity; c++) if (!used.has(c)) return c;
      return 0;
    };
    const freqOf = (id: string): number => count.get(keyOf.get(id) ?? -1) ?? 0;
    const stats = () => ({ size: order.length, hits, misses, evicted: evicted.length, ties });
    const writeColumn = (key: number): PanelEvent[] => {
      const c = column.get(key) ?? 0;
      return [
        g({ type: 'setCell', row: 0, col: c, value: key }),
        g({ type: 'setCell', row: 1, col: c, value: value.get(key) ?? 0 }),
        g({ type: 'setCell', row: 2, col: c, value: count.get(key) ?? 0 }),
      ];
    };
    /** Where a node of `f` uses belongs: after everything with a count of `f` or less. */
    const slotFor = (f: number): number => order.filter((id) => freqOf(id) <= f).length;
    /** Unlinks `id` (if present) and links it back in at `target`. Constant many events. */
    const moveTo = (id: string, target: number): PanelEvent[] => {
      const events: PanelEvent[] = [];
      const at = order.indexOf(id);
      if (at >= 0) {
        const before = at > 0 ? (order[at - 1] ?? null) : null;
        const after = order[at + 1] ?? null;
        if (before === null) events.push(l({ type: 'pointer', name: 'head', id: after }));
        else events.push(l({ type: 'link', from: before, to: after }));
        if (after === null) events.push(l({ type: 'pointer', name: 'tail', id: before }));
        order = order.filter((x) => x !== id);
      }
      const prev = target > 0 ? (order[target - 1] ?? null) : null;
      const next = order[target] ?? null;
      if (prev === null) events.push(l({ type: 'pointer', name: 'head', id }));
      else events.push(l({ type: 'link', from: prev, to: id }));
      events.push(l({ type: 'link', from: id, to: next }));
      if (next === null) events.push(l({ type: 'pointer', name: 'tail', id }));
      order = [...order.slice(0, target), id, ...order.slice(target)];
      return events;
    };
    const relabel = (key: number): PanelEvent =>
      l({
        type: 'setNodeValue',
        id: nodeOf.get(key) ?? '',
        value: `${key}:${count.get(key) ?? 0}`,
      });

    t.line(L.lookup)
      .say(
        `LFU throws out whatever has been used least, not whatever was used longest ago. Each ` +
          `entry carries a count; the cache holds ${plural(capacity, 'entry', 'entries')}, and the ` +
          'list below is the eviction order — every entry with the lowest count first, and inside ' +
          'one count the oldest use first. That second rule is the whole difference from LRU.',
      )
      .auxiliary('cache', 'map', stats());

    /** Raises the count of a resident key and slides its node into the right place. */
    const bump = (key: number): PanelEvent[] => {
      const id = nodeOf.get(key) ?? '';
      count.set(key, (count.get(key) ?? 0) + 1);
      const target = (() => {
        const without = order.filter((x) => x !== id);
        return without.filter((x) => freqOf(x) <= (count.get(key) ?? 0)).length;
      })();
      return [relabel(key), ...writeColumn(key), ...moveTo(id, target)];
    };

    for (const op of ops) {
      const id = nodeOf.get(op.key);
      if (op.name === 'get') {
        if (id === undefined) {
          misses++;
          results.push('miss');
          t.line(L.miss)
            .say(`get(${op.key}): not in the map. A miss changes no count and moves nothing.`)
            .panels(l({ type: 'highlightNode', ids: [], style: 'found' }));
          t.auxiliary('cache', 'map', stats());
          t.auxiliary('answers', 'array', results.slice());
          continue;
        }
        hits++;
        const v = value.get(op.key) ?? 0;
        results.push(v);
        const before = count.get(op.key) ?? 0;
        t.line(L.hit)
          .say(
            `get(${op.key}) returns ${v}, and the read is a use: the count goes from ${before} to ` +
              `${before + 1}, so the node moves back past everything counted ${before + 1} or ` +
              'less. It is now the newest at its count, and the last of them to be evicted.',
          )
          .panels(l({ type: 'highlightNode', ids: [id], style: 'found' }), ...bump(op.key));
        t.auxiliary('cache', 'map', stats());
        t.auxiliary('answers', 'array', results.slice());
        continue;
      }

      const v = op.value ?? 0;
      if (id !== undefined) {
        value.set(op.key, v);
        t.line(L.update)
          .say(
            `put(${op.key}, ${v}): the key is already held, so this overwrites the value and ` +
              'counts as a use, exactly like a read would.',
          )
          .panels(l({ type: 'highlightNode', ids: [id], style: 'found' }), ...bump(op.key));
        t.auxiliary('cache', 'map', stats());
        continue;
      }

      if (order.length === capacity) {
        const victimId = order[0] ?? '';
        const victim = keyOf.get(victimId) ?? 0;
        const lowest = freqOf(victimId);
        const tied = order.filter((x) => freqOf(x) === lowest).map((x) => keyOf.get(x) ?? 0);
        if (tied.length > 1) ties++;
        evicted.push(victim);
        t.line(L.victim)
          .say(
            `put(${op.key}, ${v}) and the cache is full. The lowest count is ${lowest}, ` +
              (tied.length > 1
                ? `shared by ${plural(tied.length, 'key')}: ${tied.join(', ')}. The tie goes to ` +
                  `the one used longest ago, which is ${victim} — the front of the list. ` +
                  `Settling it the other way would have evicted ` +
                  `${tied[tied.length - 1] ?? victim} instead.`
                : `held by ${victim} alone, so it is the victim.`),
          )
          .panels(
            l({ type: 'highlightNode', ids: [], style: 'found' }),
            l({ type: 'highlightNode', ids: [victimId], style: 'swap' }),
          );
        const col = column.get(victim) ?? 0;
        t.line(L.evictMap)
          .say(`${victim} leaves: its map column is cleared and its node comes off the front.`)
          .panels(
            g({ type: 'setCell', row: 0, col, value: null }),
            g({ type: 'setCell', row: 1, col, value: null }),
            g({ type: 'setCell', row: 2, col, value: null }),
            l({ type: 'pointer', name: 'head', id: order[1] ?? null }),
            l({ type: 'deleteNode', id: victimId }),
          );
        order = order.slice(1);
        column.delete(victim);
        value.delete(victim);
        count.delete(victim);
        nodeOf.delete(victim);
        keyOf.delete(victimId);
      }

      const fresh = `f${counter++}`;
      nodeOf.set(op.key, fresh);
      keyOf.set(fresh, op.key);
      column.set(op.key, freeColumn());
      value.set(op.key, v);
      count.set(op.key, 1);
      t.line(L.insert)
        .say(
          `put(${op.key}, ${v}): a new entry starts on a count of 1, which is the lowest there ` +
            'is, so it joins the front group — behind anything already counted 1, because those ' +
            'were used earlier. A brand new entry is close to eviction, not far from it.',
        )
        .panels(
          l({ type: 'highlightNode', ids: [], style: 'swap' }),
          l({ type: 'highlightNode', ids: [], style: 'found' }),
          l({ type: 'createNode', id: fresh, value: `${op.key}:1` }),
          ...writeColumn(op.key),
          ...moveTo(fresh, slotFor(1)),
        );
      t.auxiliary('cache', 'map', stats());
    }

    const resident = order.map((id) => `${keyOf.get(id) ?? 0} (${freqOf(id)})`);
    t.line(L.push)
      .say(
        `${plural(ops.length, 'operation')} done: ${plural(hits, 'hit')}, ${misses} missed, and ` +
          `${plural(evicted.length, 'key')} evicted` +
          (evicted.length === 0 ? '' : ` (${evicted.join(', ')})`) +
          `, ${ties} of those decided by a tie on the lowest count. In eviction order what is ` +
          `left is ${resident.length === 0 ? 'nothing' : resident.join(', ')}. A count only ever ` +
          'goes up, so an entry that was popular once is hard to dislodge later — that is the ' +
          'weakness LFU trades away for its resistance to a single scan.',
      )
      .panels(l({ type: 'highlightNode', ids: [], style: 'found' }));
    t.auxiliary('cache', 'map', stats());
    t.auxiliary('answers', 'array', results.slice());
    return t.finish();
  },
});
