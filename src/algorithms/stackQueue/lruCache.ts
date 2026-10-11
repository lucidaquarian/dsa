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

const source = `class LRUCache {
  map = new Map<number, Node>();          // key -> the node holding it
  head: Node | null = null;               // most recently used
  tail: Node | null = null;               // least recently used
  get(key: number): number {
    const node = this.map.get(key);
    if (!node) return -1;                 // a miss moves nothing
    this.moveToFront(node);               // a read counts as a use
    return node.value;
  }
  put(key: number, value: number): void {
    const found = this.map.get(key);
    if (found) { found.value = value; this.moveToFront(found); return; }
    if (this.map.size === this.capacity) {
      this.map.delete(this.tail.key);     // the victim is the tail, never a search
      this.unlink(this.tail);
    }
    const node = new Node(key, value);
    this.map.set(key, node);
    this.pushFront(node);
  }
  moveToFront(node: Node): void {
    this.unlink(node);                    // O(1): the node knows both neighbours
    this.pushFront(node);
  }
}
`;

const L = {
  lookup: 6,
  miss: 7,
  use: 8,
  hit: 9,
  find: 12,
  update: 13,
  full: 14,
  evictMap: 15,
  evictList: 16,
  create: 18,
  insertMap: 19,
  pushFront: 20,
  move: 23,
  front: 24,
};

const MAP = 'map';
const LIST = 'list';
const MISS = -1;

export interface LruOutcome {
  /** One entry per `get`, in order: the value found, or -1. */
  results: number[];
  /** Keys thrown out, in the order they were thrown out. */
  evicted: number[];
  hits: number;
}

/** Straight LRU from the definition: newest first, and the victim is whatever is last. */
export function simulateLru(ops: readonly CacheOp[], capacity: number): LruOutcome {
  const store = new Map<number, number>();
  const recency: number[] = []; // newest first
  const results: number[] = [];
  const evicted: number[] = [];
  let hits = 0;
  const touch = (key: number): void => {
    const at = recency.indexOf(key);
    if (at >= 0) recency.splice(at, 1);
    recency.unshift(key);
  };
  for (const op of ops) {
    if (op.name === 'get') {
      const value = store.get(op.key);
      if (value === undefined) {
        results.push(MISS);
        continue;
      }
      hits++;
      results.push(value);
      touch(op.key);
      continue;
    }
    if (!store.has(op.key) && store.size === capacity) {
      const victim = recency[recency.length - 1];
      if (victim !== undefined) {
        evicted.push(victim);
        store.delete(victim);
        recency.pop();
      }
    }
    store.set(op.key, op.value ?? 0);
    touch(op.key);
  }
  return { results, evicted, hits };
}

/** True when least-recently-used and first-in-first-out would throw out different keys. */
export function lruBeatsFifo(ops: readonly CacheOp[], capacity: number): boolean {
  const lru = simulateLru(ops, capacity);
  const store = new Map<number, number>();
  const arrival: number[] = [];
  const fifo: number[] = [];
  for (const op of ops) {
    if (op.name === 'get') continue;
    if (!store.has(op.key) && store.size === capacity) {
      const victim = arrival.shift();
      if (victim !== undefined) {
        fifo.push(victim);
        store.delete(victim);
      }
    }
    if (!store.has(op.key)) arrival.push(op.key);
    store.set(op.key, op.value ?? 0);
  }
  return lru.evicted.join(',') !== fifo.join(',');
}

const DEFAULT_CAPACITY = 3;
const DEFAULT_OPS = 'put 1 10, put 2 20, put 3 30, get 1, put 4 40, get 2, get 3, put 5 50, get 1';

/**
 * A workload that evicts, hits, and — the point of the page — evicts something other than the
 * oldest arrival, so a run distinguishes least-recently-used from first-in-first-out.
 */
export function generateLruInput(seed: number): CacheInput {
  const rng = createRng(seed);
  const capacity = rng.int(2, 4);
  for (let attempt = 0; attempt < 200; attempt++) {
    const ops: CacheOp[] = [];
    const seen: number[] = [];
    for (let i = 0; i < 11; i++) {
      const read = seen.length > 0 && rng.next() < 0.4;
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
    const outcome = simulateLru(ops, capacity);
    if (outcome.evicted.length >= 2 && outcome.hits >= 2 && lruBeatsFifo(ops, capacity)) {
      return { capacity, ops: formatCacheOps(ops) };
    }
  }
  return { capacity: DEFAULT_CAPACITY, ops: DEFAULT_OPS };
}

export const lruCache = defineAlgorithm({
  id: 'lru-cache',
  name: 'LRU cache',
  category: 'stack-queue',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(capacity)' },
  tags: ['cache', 'hash-map', 'doubly-linked-list', 'eviction', 'constant-time'],
  source: { ts: source },
  inputSchema: cacheSchema(DEFAULT_CAPACITY, DEFAULT_OPS),
  generateInput: (seed) => generateLruInput(seed),
  run(input: CacheInput) {
    const capacity = clampCapacity(input.capacity);
    const ops = parseCacheOps(input.ops);
    const t = CompositeTracer.of(
      [
        {
          name: MAP,
          kind: 'grid',
          title: 'Hash map: key → value',
          state: createGridSnapshot(2, capacity, { rowLabels: ['key', 'val'] }),
        },
        {
          name: LIST,
          kind: 'linked',
          title: 'Recency list: head is newest, tail is the next to go',
          state: createLinkedSnapshot([], { mode: 'list', doubly: true, idPrefix: 'n' }),
        },
      ],
      { direction: 'column', weights: [1, 1] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: MAP, kind: 'grid', event });
    const l = (event: EventMap['linked']): PanelEvent => ({ name: LIST, kind: 'linked', event });

    // The map: which column each resident key sits in, so an update rewrites one column.
    const column = new Map<number, number>();
    const value = new Map<number, number>();
    // The list: node ids newest first. Real code follows prev/next pointers; the array is only
    // bookkeeping, and every step below changes a constant number of links whatever its length.
    let order: string[] = [];
    const nodeOf = new Map<number, string>();
    const keyOf = new Map<string, number>();
    let counter = 0;
    const results: (number | 'miss')[] = [];
    const evicted: number[] = [];
    let hits = 0;
    let misses = 0;
    let links = 0;

    const freeColumn = (): number => {
      const used = new Set(column.values());
      for (let c = 0; c < capacity; c++) if (!used.has(c)) return c;
      return 0;
    };
    const stats = () => ({ size: order.length, hits, misses, evicted: evicted.length });
    const writeColumn = (key: number): PanelEvent[] => {
      const c = column.get(key) ?? 0;
      return [
        g({ type: 'setCell', row: 0, col: c, value: key }),
        g({ type: 'setCell', row: 1, col: c, value: value.get(key) ?? 0 }),
      ];
    };
    /** Pointer and link events that put `id` at the head, unlinking it from where it was. */
    const toFront = (id: string): PanelEvent[] => {
      const at = order.indexOf(id);
      const events: PanelEvent[] = [];
      if (at === 0) return events;
      if (at > 0) {
        const before = order[at - 1];
        const after = order[at + 1] ?? null;
        if (before !== undefined) events.push(l({ type: 'link', from: before, to: after }));
        if (after === null && before !== undefined) {
          events.push(l({ type: 'pointer', name: 'tail', id: before }));
        }
        order = order.filter((x) => x !== id);
      }
      events.push(l({ type: 'link', from: id, to: order[0] ?? null }));
      events.push(l({ type: 'pointer', name: 'head', id }));
      if (order.length === 0) events.push(l({ type: 'pointer', name: 'tail', id }));
      order = [id, ...order];
      links += events.length;
      return events;
    };

    t.line(L.lookup)
      .say(
        `A cache of ${plural(capacity, 'entry', 'entries')} needs two answers at once: where a key ` +
          'is, and which entry has gone longest without being used. A hash map answers the first ' +
          'in O(1) and knows nothing about order; a doubly linked list answers the second in O(1) ' +
          'and cannot find a key. Together, with the map storing the list node itself, both are O(1).',
      )
      .auxiliary('cache', 'map', stats());

    for (const op of ops) {
      const id = nodeOf.get(op.key);
      if (op.name === 'get') {
        if (id === undefined) {
          misses++;
          results.push('miss');
          t.line(L.miss)
            .say(`get(${op.key}): the map has no such key, so it is a miss. Nothing moves.`)
            .panels(l({ type: 'highlightNode', ids: [], style: 'found' }));
          t.auxiliary('cache', 'map', stats());
          t.auxiliary('answers', 'array', results.slice());
          continue;
        }
        hits++;
        const v = value.get(op.key) ?? 0;
        results.push(v);
        const wasFront = order[0] === id;
        t.line(L.hit)
          .say(
            `get(${op.key}) hits: the map hands back the node directly, so the value ${v} costs ` +
              'one lookup. ' +
              (wasFront
                ? 'It was already at the head, so the list does not change.'
                : 'Reading counts as using, so the node is unlinked and pushed to the head — ' +
                  'a constant number of pointer writes, at most four, no matter how long the ' +
                  'list is.'),
          )
          .panels(
            l({ type: 'highlightNode', ids: [id], style: 'found' }),
            ...toFront(id),
            ...writeColumn(op.key),
          );
        t.auxiliary('cache', 'map', stats());
        t.auxiliary('answers', 'array', results.slice());
        continue;
      }

      const v = op.value ?? 0;
      if (id !== undefined) {
        value.set(op.key, v);
        t.line(L.update)
          .say(
            `put(${op.key}, ${v}): the key is already here, so the value is overwritten and the ` +
              'node moves to the head. No eviction — the cache did not grow.',
          )
          .panels(
            l({ type: 'highlightNode', ids: [id], style: 'found' }),
            ...writeColumn(op.key),
            ...toFront(id),
          );
        t.auxiliary('cache', 'map', stats());
        continue;
      }

      if (order.length === capacity) {
        const victimId = order[order.length - 1] ?? '';
        const victim = keyOf.get(victimId) ?? 0;
        const before = order[order.length - 2] ?? null;
        const col = column.get(victim) ?? 0;
        evicted.push(victim);
        const ages = order.map((nid) => keyOf.get(nid) ?? 0);
        t.line(L.evictMap)
          .say(
            `put(${op.key}, ${v}) needs a slot and the cache is full. The tail is ${victim}: ` +
              `by recency the order is ${ages.join(' > ')}, so ${victim} is the one that has gone ` +
              'longest without a use. It is read off the tail pointer, not searched for.',
          )
          .panels(
            l({ type: 'highlightNode', ids: [], style: 'found' }),
            l({ type: 'highlightNode', ids: [victimId], style: 'swap' }),
          );
        const drop: PanelEvent[] = [
          g({ type: 'setCell', row: 0, col, value: null }),
          g({ type: 'setCell', row: 1, col, value: null }),
          l({ type: 'pointer', name: 'tail', id: before }),
          l({ type: 'deleteNode', id: victimId }),
        ];
        links += 2;
        t.line(L.evictList)
          .say(`${victim} leaves both structures: its map column is cleared and its node unlinked.`)
          .panels(...drop);
        order = order.slice(0, -1);
        column.delete(victim);
        value.delete(victim);
        nodeOf.delete(victim);
        keyOf.delete(victimId);
      }

      const fresh = `n${counter++}`;
      nodeOf.set(op.key, fresh);
      keyOf.set(fresh, op.key);
      column.set(op.key, freeColumn());
      value.set(op.key, v);
      t.line(L.pushFront)
        .say(
          `put(${op.key}, ${v}): a new node goes on the front of the list and the map records ` +
            `where it is. ${op.key} is now the newest entry and the furthest from eviction.`,
        )
        .panels(
          l({ type: 'highlightNode', ids: [], style: 'swap' }),
          l({ type: 'highlightNode', ids: [], style: 'found' }),
          l({ type: 'createNode', id: fresh, value: op.key }),
          ...writeColumn(op.key),
          ...toFront(fresh),
        );
      t.auxiliary('cache', 'map', stats());
    }

    const resident = order.map((id) => keyOf.get(id) ?? 0);
    t.line(L.move)
      .say(
        `${plural(ops.length, 'operation')} done: ${plural(hits, 'hit')}, ${misses} missed, and ` +
          `${plural(evicted.length, 'key')} thrown out` +
          (evicted.length === 0 ? '' : ` (${evicted.join(', ')})`) +
          `. What is left, newest first, is ${resident.length === 0 ? 'nothing' : resident.join(', ')}. ` +
          `Every operation cost one map lookup and at most ${plural(4, 'pointer write')}; the ` +
          `${links} writes across the whole run never depended on how full the cache was.`,
      )
      .panels(l({ type: 'highlightNode', ids: [], style: 'found' }));
    t.auxiliary('cache', 'map', stats());
    t.auxiliary('answers', 'array', results.slice());
    return t.finish();
  },
});
