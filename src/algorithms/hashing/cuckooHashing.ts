import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';

const source = `class CuckooTable {
  t1: (number | null)[]; t2: (number | null)[]; keys: number[] = []; seed = 0;
  h1(key: number): number { return mix(key, this.seed * 2 + 1) % this.t1.length; }
  h2(key: number): number { return mix(key, this.seed * 2 + 2) % this.t2.length; }
  insert(key: number): boolean {
    let cur = key;
    for (let step = 0; step < 2 * this.t1.length; step++) {
      const first = step % 2 === 0;
      const slot = first ? this.h1(cur) : this.h2(cur);
      const table = first ? this.t1 : this.t2;
      const evicted = table[slot];
      table[slot] = cur;                  // the arriving key always wins the slot
      if (evicted === null) return true;
      cur = evicted;                      // the loser goes on to its other table
    }
    return false;                         // 2m hops and no gap: assume a cycle
  }
  add(key: number): void {
    this.keys.push(key);
    let ok = this.insert(key);
    while (!ok) ok = this.rehash();       // reseed until the whole set fits
  }
  lookup(key: number): boolean {
    return this.t1[this.h1(key)] === key || this.t2[this.h2(key)] === key;
  }
  rehash(): boolean {
    this.seed++;
    this.t1.fill(null); this.t2.fill(null);
    return this.keys.every((k) => this.insert(k));  // one pass over the key set
  }
}
`;

const L = {
  insert: 5,
  slot: 9,
  evicted: 11,
  place: 12,
  cycle: 16,
  reseed: 21,
  lookup: 24,
  empty: 28,
  reinsert: 29,
};

export interface CuckooInput {
  keys: number[];
  m: number;
}

/** One 32-bit mix of a key under a salt; the two tables use two different salts. */
export function mix(key: number, salt: number): number {
  let x = (key ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export const h1 = (key: number, seed: number, m: number): number => mix(key, seed * 2 + 1) % m;
export const h2 = (key: number, seed: number, m: number): number => mix(key, seed * 2 + 2) % m;

/** How many times the tables may be rebuilt with fresh hash functions before giving up. */
const MAX_RESEEDS = 12;

export interface CuckooOutcome {
  /** Longest eviction chain: 1 is a plain placement, 2 or more is a cascade. */
  longestChain: number;
  rehashes: number;
  seed: number;
  /** Final contents, `null` where the slot is empty. */
  tables: [(number | null)[], (number | null)[]];
  complete: boolean;
}

/**
 * The placement the tracer will narrate, worked out ahead of time so the input generator can
 * insist on an input that actually shows an eviction chain and a rebuild.
 */
export function simulateCuckoo(keys: readonly number[], m: number): CuckooOutcome {
  let seed = 0;
  let rehashes = 0;
  let longestChain = 1;
  let t1 = new Array<number | null>(m).fill(null);
  let t2 = new Array<number | null>(m).fill(null);
  const placed: number[] = [];

  const insert = (key: number): boolean => {
    let cur = key;
    let chain = 0;
    for (let step = 0; step < 2 * m; step++) {
      chain++;
      const first = step % 2 === 0;
      const slot = first ? h1(cur, seed, m) : h2(cur, seed, m);
      const table = first ? t1 : t2;
      const evicted = table[slot] ?? null;
      table[slot] = cur;
      if (evicted === null) {
        longestChain = Math.max(longestChain, chain);
        return true;
      }
      cur = evicted;
    }
    return false;
  };

  for (const key of keys) {
    placed.push(key);
    let ok = insert(key);
    while (!ok) {
      if (rehashes >= MAX_RESEEDS) {
        return { longestChain, rehashes, seed, tables: [t1, t2], complete: false };
      }
      rehashes++;
      seed++;
      t1 = new Array<number | null>(m).fill(null);
      t2 = new Array<number | null>(m).fill(null);
      ok = placed.every((k) => insert(k));
    }
  }
  return { longestChain, rehashes, seed, tables: [t1, t2], complete: true };
}

const DEFAULT_KEYS = [67, 99, 54, 51, 78, 13, 27, 19, 71];
const DEFAULT_M = 8;
const DEFAULT_N = 9;

/**
 * Keys that both cascade and cycle. A cuckoo table whose every insert lands first shows nothing,
 * and a table that never cycles hides the one failure mode the structure has.
 */
export function generateCuckooInput(seed: number): CuckooInput {
  const rng = createRng(seed);
  const m = DEFAULT_M;
  for (let attempt = 0; attempt < 1500; attempt++) {
    const keys = rng.shuffle(Array.from({ length: 90 }, (_, i) => i + 10)).slice(0, DEFAULT_N);
    const o = simulateCuckoo(keys, m);
    if (o.complete && o.longestChain >= 3 && o.rehashes >= 1 && o.rehashes <= 2) return { keys, m };
  }
  return { keys: [...DEFAULT_KEYS], m };
}

const clampM = (m: number): number => Math.max(4, Math.min(12, Math.floor(m)));

export const cuckooHashing = defineAlgorithm({
  id: 'cuckoo-hashing',
  name: 'Cuckoo hashing',
  category: 'hashing',
  structure: 'grid',
  complexity: {
    time: { best: 'O(1)', average: 'O(1) amortised', worst: 'O(n) on a rebuild' },
    space: 'O(m)',
  },
  tags: ['open-addressing', 'two-tables', 'eviction', 'worst-case-lookup', 'rehash'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'keys',
        label: 'Keys to insert',
        size: { min: 3, max: 12, default: DEFAULT_N },
        range: [10, 99],
        distinct: true,
      },
      { kind: 'int', key: 'm', label: 'Slots per table', range: [4, 12], default: DEFAULT_M },
    ],
  },
  generateInput: (seed) => generateCuckooInput(seed),
  run(input: CuckooInput) {
    const m = clampM(input.m);
    const keys = [...new Set(input.keys)].slice(0, 12);
    const t = GridTracer.empty(2, m, {
      rowLabels: ['T1', 'T2'],
      colLabels: Array.from({ length: m }, (_, i) => String(i)),
    });
    let seed = 0;
    let rehashes = 0;
    let hops = 0;
    let longest = 1;
    const placed: number[] = [];
    const stats = () => ({
      keys: placed.length,
      load: (placed.length / (2 * m)).toFixed(2),
      hops,
      rebuilds: rehashes,
    });
    const at = (row: number, col: number): number | null => {
      const v = t.cell(row, col);
      return typeof v === 'number' ? v : null;
    };
    const homes = (key: number): [number, number] => [h1(key, seed, m), h2(key, seed, m)];

    t.line(L.insert)
      .say(
        `Two tables of ${plural(m, 'slot')} and one hash function each. A key lives in T1 at ` +
          'h1(key) or in T2 at h2(key) — nowhere else, ever. That is what makes a lookup two ' +
          'reads in the worst case, and it is what forces the evictions.',
      )
      .auxiliary('table', 'map', stats());

    /** Places `key`, evicting whoever is in the way. False when the hop limit was hit. */
    const insert = (key: number): boolean => {
      const [a, b] = homes(key);
      t.line(L.slot)
        .say(`insert(${key}): h1 = ${a} in T1, h2 = ${b} in T2. Try T1 first.`)
        .pathCell([]);
      t.highlightCell(
        [
          [0, a],
          [1, b],
        ],
        'compare',
      );
      const chain: [number, number][] = [];
      let cur = key;
      for (let step = 0; step < 2 * m; step++) {
        const first = step % 2 === 0;
        const [p, q] = homes(cur);
        const slot = first ? p : q;
        const row = first ? 0 : 1;
        const evicted = at(row, slot);
        chain.push([row, slot]);
        hops++;
        if (evicted === null) {
          t.line(L.place)
            .say(
              step === 0
                ? `T${row + 1} slot ${slot} is free, so ${cur} lands there straight away.`
                : `T${row + 1} slot ${slot} is free: ${cur} lands there and the chain stops. ` +
                    `${plural(step, 'key')} moved to make room for one insert.`,
            )
            .setCell(row, slot, cur);
          if (chain.length > 1) t.pathCell([...chain]);
          longest = Math.max(longest, step + 1);
          return true;
        }
        const [na, nb] = homes(evicted);
        const nextRow = first ? 1 : 0;
        const nextSlot = first ? nb : na;
        t.line(L.evicted)
          .say(
            `T${row + 1} slot ${slot} already holds ${evicted}. ${cur} takes the slot anyway and ` +
              `${evicted} is thrown out — its only other home is T${nextRow + 1} slot ` +
              `${nextSlot}, so that is where it goes next.`,
          )
          .setCell(row, slot, cur);
        t.pathCell([...chain]);
        cur = evicted;
      }
      return false;
    };

    /**
     * Empties both tables, moves to fresh hash functions, and re-inserts every key. True when
     * all of them fitted; false when this set of functions cycles too, which is the caller's
     * cue to reseed again.
     *
     * Returning rather than recursing is the point. Re-inserting through `place` let a key that
     * cycled start a nested rebuild, and that nested rebuild re-inserted the whole list from
     * empty — so when control unwound, every key still to come in the outer loop was already
     * home. `insert` has no already-present check, so it wrote a second copy: a key in T1 and
     * in T2 at once, which is the one thing this structure promises cannot happen. On inputs
     * where no duplicate survived it still perturbed the eviction order enough to cycle again,
     * and the page reported one rebuild more than the algorithm needs. The reference
     * implementation in this file (`simulateCuckoo`, which the input generator runs) reseeds in
     * a loop for exactly this reason.
     */
    const rebuild = (): boolean => {
      rehashes++;
      t.line(L.reseed)
        .say(
          `${plural(2 * m, 'hop')} without an empty slot means the chain is going round in a ` +
            `circle. There is no way to fit ${plural(placed.length, 'key')} under these two hash ` +
            'functions, so the only cure is to pick new ones and rebuild.',
        )
        .pathCell([]);
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < m; col++) {
          if (at(row, col) !== null) {
            t.line(L.empty).say('Empty both tables.').setCell(row, col, null);
          }
        }
      }
      seed++;
      // A rebuild is the one turning point a run of this page has: everything placed under the
      // old pair of hash functions is thrown away and laid down again under a new pair.
      t.line(L.reinsert)
        .say(`New hash functions (seed ${seed}). Re-insert all ${placed.length} keys from scratch.`)
        .phase(`seed ${seed}`);
      t.line(L.reinsert).highlightCell([], 'compare');
      for (const key of placed) if (!insert(key)) return false;
      return true;
    };

    /** Inserts, and on a cycle rebuilds — unless the tables are simply too full to ever fit. */
    const place = (key: number): void => {
      if (insert(key)) return;
      while (rehashes < MAX_RESEEDS) {
        if (rebuild()) return;
      }
      t.line(L.cycle)
        .say(
          `Even after ${MAX_RESEEDS} rebuilds these keys will not fit in ${2 * m} slots. ` +
            'Past the threshold no choice of hash functions helps; a real table grows here.',
        )
        .note('full');
    };

    // Fill, then query: every key goes in — with a rebuild wherever a chain goes round in a
    // circle — and two lookups follow. Those are the phases, and this is the first of them. It
    // carries no sentence of its own, because the opening above is still the one on screen.
    if (keys.length > 0) t.line(L.insert).phase('inserts');

    for (const key of keys) {
      placed.push(key);
      place(key);
      t.auxiliary('table', 'map', stats());
    }

    t.pathCell([]);
    // The inserts are done; what follows is the two reads that are the whole point of keeping a
    // key to two homes. This one does need a sentence: the one left on screen is the last insert,
    // which is what the tick says the run has finished doing.
    t.line(L.lookup)
      .say(
        'The table is built. Now read from it: two slots answer for any key, T1 at h1 and T2 at ' +
          'h2, whether the key is there or not.',
      )
      .phase('lookups');
    const present = keys[Math.floor(keys.length / 2)] ?? keys[0] ?? 0;
    const absent = (() => {
      for (let k = 10; k < 100; k++) if (!keys.includes(k)) return k;
      return 0;
    })();
    for (const [key, label] of [
      [present, 'stored'],
      [absent, 'never inserted'],
    ] as const) {
      const [a, b] = homes(key);
      const found = at(0, a) === key ? 0 : at(1, b) === key ? 1 : null;
      t.line(L.lookup)
        .say(
          `lookup(${key}): read T1 slot ${a} and T2 slot ${b}. ` +
            (found === null
              ? `Neither holds ${key}, so it is absent — after exactly two reads, whatever the ` +
                'load factor is.'
              : `T${found + 1} holds it. Two reads is the worst case here, not the average: it is ` +
                `${label} and there is nowhere else it could be.`),
        )
        .highlightCell(
          [
            [0, a],
            [1, b],
          ],
          found === null ? 'compare' : 'found',
        );
    }

    t.line(L.insert)
      .say(
        `${plural(placed.length, 'key')} in ${2 * m} slots, load ${(placed.length / (2 * m)).toFixed(2)}. ` +
          `${plural(hops, 'hop')} in total, the longest chain ${longest} long, and ` +
          `${plural(rehashes, 'rebuild', 'rebuilds')}. Past a load of about 0.5 the chains stop ` +
          'terminating and rebuilds take over, which is why two tables are usually kept half empty.',
      )
      .auxiliary('table', 'map', stats());
    t.clear();
    return t.finish();
  },
});
