import { describe, expect, it } from 'vitest';
import {
  bloomFilter,
  bloomHash,
  bloomPositions,
  generateBloomInput,
} from '@/algorithms/hashing/bloomFilter';
import {
  consistentHashing,
  generateRingInput,
  ringHash,
} from '@/algorithms/hashing/consistentHashing';
import { cuckooHashing, generateCuckooInput, h1, h2 } from '@/algorithms/hashing/cuckooHashing';
import type { CuckooInput } from '@/algorithms/hashing/cuckooHashing';
import { parseWords } from '@/algorithms/hashing/input';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, GridSnapshot, HashSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'hash' | 'graph' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const messages = (trace: Trace): string[] =>
  trace.events.map((e) => e.message ?? '').filter((m) => m.length > 0);

/* ------------------------------------------------------------------ Bloom */

/**
 * The definition, written out: `k` salted hashes per item, and the bit at each one goes to 1.
 * Nothing here reads the traced implementation — only the hash it advertises in its source.
 */
function referenceBits(items: readonly string[], k: number, m: number): boolean[] {
  const bits = new Array<boolean>(m).fill(false);
  for (const item of items) {
    for (let i = 0; i < k; i++) bits[bloomHash(item, i, m)] = true;
  }
  return bits;
}

const setBits = (s: HashSnapshot): boolean[] => s.buckets.map((bucket) => bucket.length > 0);

describe('Bloom filter', () => {
  it('sets exactly the bits the k hashes point at, on generated and default input', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const input = generateBloomInput(seed);
      const items = parseWords(input.items);
      const snapshot = lastOf(bloomFilter.run(input));
      expect(setBits(snapshot), `seed ${seed}`).toEqual(referenceBits(items, input.k, input.m));
      expect(snapshot.capacity).toBe(input.m);
    }
    const fromSchema = {
      items: 'egg, owl, elm, fox, ewe',
      queries: 'tea, bee, rye, cow',
      m: 20,
      k: 3,
    };
    expect(setBits(lastOf(bloomFilter.run(fromSchema)))).toEqual(
      referenceBits(parseWords(fromSchema.items), 3, 20),
    );
  });

  it('has no false negatives: every added item finds all of its bits set', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const input = generateBloomInput(seed);
      const bits = setBits(lastOf(bloomFilter.run(input)));
      for (const item of parseWords(input.items)) {
        for (const position of bloomPositions(item, input.k, input.m)) {
          expect(bits[position], `${item} bit ${position} on seed ${seed}`).toBe(true);
        }
      }
      const said = messages(bloomFilter.run(input));
      expect(said.some((m) => m.includes('no false negatives'))).toBe(true);
    }
  });

  /**
   * A filter that hashes once still answers every member "possibly present", so no correctness
   * check notices. What changes is the work: k arrows per item, and k bits set instead of one.
   */
  it('hashes every item k times, and touches k positions per query', () => {
    const input = generateBloomInput(2);
    const trace = bloomFilter.run(input);
    const probes = trace.events.filter((e) => e.type === 'probe').map((e) => e.slots.length);
    expect(Math.max(...probes)).toBe(input.k);
    const adds = trace.events.filter(
      (e) => e.type === 'probe' && (e.message ?? '').startsWith('add('),
    );
    expect(adds).toHaveLength(parseWords(input.items).length);
    for (const add of adds) {
      if (add.type === 'probe') expect(add.slots).toHaveLength(input.k);
    }
    // Union of k positions per item: with one hash function this collapses to at most n bits.
    const union = new Set(
      parseWords(input.items).flatMap((item) => bloomPositions(item, input.k, input.m)),
    );
    expect(setBits(lastOf(trace)).filter(Boolean)).toHaveLength(union.size);
  });

  it('reaches a real false positive and names the items that caused it, on every default', () => {
    for (let seed = 0; seed <= 7; seed++) {
      const input = generateBloomInput(seed);
      const items = parseWords(input.items);
      const bits = referenceBits(items, input.k, input.m);
      const strangers = parseWords(input.queries).filter((q) => !items.includes(q));
      const wrong = strangers.filter((q) =>
        bloomPositions(q, input.k, input.m).every((p) => bits[p]),
      );
      const clean = strangers.filter((q) => !wrong.includes(q));
      expect(wrong.length, `seed ${seed} has a false positive`).toBeGreaterThanOrEqual(1);
      expect(clean.length, `seed ${seed} also has a certain miss`).toBeGreaterThanOrEqual(1);
      const said = messages(bloomFilter.run(input));
      expect(said.some((m) => m.includes('false positive'))).toBe(true);
      expect(said.some((m) => m.includes('definitely not in the set'))).toBe(true);
      // The culprits have to be named, not just counted.
      const blame = said.find((m) => m.includes('That is a false positive')) ?? '';
      for (const owner of new Set(
        bloomPositions(wrong[0] ?? '', input.k, input.m).map((p) => {
          const first = items.find((item) => bloomPositions(item, input.k, input.m).includes(p));
          return first ?? '';
        }),
      )) {
        expect(blame, `seed ${seed} blames ${owner}`).toContain(owner);
      }
    }
  });
});

/* ----------------------------------------------------- Consistent hashing */

const ringPoints = (server: string, replicas: number) =>
  Array.from({ length: replicas }, (_, r) => ({
    server,
    pos: ringHash(`${server}#${r}`),
    id: `v${server}${r}`,
  }));

/** Successor on the ring, wrapping past the top — written from the definition. */
function referenceOwner(
  key: string,
  points: readonly { server: string; pos: number; id: string }[],
): string {
  const sorted = [...points].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
  const h = ringHash(key);
  return (sorted.find((p) => p.pos >= h) ?? sorted[0])?.server ?? '?';
}

/** Server letters that still have points on the ring at the end of a run. */
function liveServers(s: GraphSnapshot): Map<string, number> {
  const counts = new Map<string, number>();
  for (const node of Object.values(s.nodes)) {
    if (!node.id.startsWith('v')) continue;
    const letter = node.label.slice(0, 1);
    counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  return counts;
}

describe('Consistent hashing', () => {
  it('labels every key with the first server clockwise, at the end of the run', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const input = generateRingInput(seed);
      const snapshot = lastOf(consistentHashing.run(input));
      const servers = liveServers(snapshot);
      const points = [...servers.keys()].flatMap((s) => ringPoints(s, input.replicas));
      for (const node of Object.values(snapshot.nodes)) {
        if (node.id.startsWith('v')) continue;
        expect(node.meta.to, `${node.label} on seed ${seed}`).toBe(referenceOwner(node.id, points));
      }
      expect(Object.keys(snapshot.nodes).filter((id) => !id.startsWith('v'))).toHaveLength(
        input.keys,
      );
    }
  });

  /**
   * One point per server places every key just as correctly and balances far worse, so only a
   * test that counts the points can see the difference. This is that test.
   */
  it('puts `replicas` points on the ring for every live server, not one', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const input = generateRingInput(seed);
      const servers = liveServers(lastOf(consistentHashing.run(input)));
      expect(servers.size).toBe(input.servers);
      for (const [server, count] of servers) {
        expect(count, `points for ${server} on seed ${seed}`).toBe(input.replicas);
      }
    }
  });

  it('moves fewer keys than hash % n when a server leaves or joins, and says so', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const input = generateRingInput(seed);
      const trace = consistentHashing.run(input);
      const said = messages(trace);
      const churn = said.filter((m) => m.includes('changed server'));
      expect(churn, `seed ${seed}`).toHaveLength(2);

      const keys = Array.from({ length: input.keys }, (_, i) => `k${i}`);
      const start = liveServers(trace.initial);
      const end = liveServers(lastOf(trace));
      const leaving = [...start.keys()].find((s) => !end.has(s)) ?? '';
      const joiner = [...end.keys()].find((s) => !start.has(s)) ?? '';
      const before = [...start.keys()].flatMap((s) => ringPoints(s, input.replicas));
      const middle = [...start.keys()]
        .filter((s) => s !== leaving)
        .flatMap((s) => ringPoints(s, input.replicas));
      const after = [...middle, ...ringPoints(joiner, input.replicas)];

      // The theorem: exactly the departing server's keys move, and nothing else.
      const held = keys.filter((k) => referenceOwner(k, before) === leaving);
      const moved = keys.filter((k) => referenceOwner(k, before) !== referenceOwner(k, middle));
      expect(moved.sort()).toEqual(held.sort());
      const taken = keys.filter((k) => referenceOwner(k, middle) !== referenceOwner(k, after));
      expect(taken.length, `seed ${seed} join takes work`).toBeGreaterThanOrEqual(1);

      // Plain modulo hashing, over the same key set and the same server lists.
      const modulo = (key: string, list: string[]) => list[ringHash(key) % list.length] ?? '';
      const startList = [...start.keys()].sort();
      const middleList = startList.filter((s) => s !== leaving);
      const afterList = [...middleList, joiner];
      const modLeave = keys.filter((k) => modulo(k, startList) !== modulo(k, middleList)).length;
      const modJoin = keys.filter((k) => modulo(k, middleList) !== modulo(k, afterList)).length;

      const count = (n: number) => `${n} key${n === 1 ? '' : 's'} of ${keys.length} changed server`;
      expect(churn[0]).toContain(count(moved.length));
      expect(churn[0]).toContain(`would have moved ${modLeave} key`);
      expect(churn[1]).toContain(count(taken.length));
      expect(churn[1]).toContain(`would have moved ${modJoin} key`);
      expect(taken.length).toBeLessThan(modJoin);
    }
  });

  it('balances better with more virtual nodes, which is what they are for', () => {
    const spread = (replicas: number): number => {
      let total = 0;
      let runs = 0;
      for (let seed = 0; seed < 20; seed++) {
        const servers = ['A', 'B', 'C', 'D'];
        const points = servers.flatMap((s) => ringPoints(s, replicas));
        const keys = Array.from({ length: 40 }, (_, i) => `key${seed}-${i}`);
        const counts = new Map(servers.map((s) => [s, 0]));
        for (const key of keys) {
          const owner = referenceOwner(key, points);
          counts.set(owner, (counts.get(owner) ?? 0) + 1);
        }
        const values = [...counts.values()];
        total += Math.max(...values) - Math.min(...values);
        runs++;
      }
      return total / runs;
    };
    expect(spread(8)).toBeLessThan(spread(1));
  });
});

/* --------------------------------------------------------------- Cuckoo */

const cells = (s: GridSnapshot): (number | null)[][] =>
  s.cells.map((row) => row.map((c) => (typeof c === 'number' ? c : null)));

/** The page's own clamp on the table size, so a reference walk uses the tables the page uses. */
const slotsPerTable = (m: number): number => Math.max(4, Math.min(12, Math.floor(m)));

interface CuckooWalk {
  /**
   * One entry per insert attempt, in the order the attempts happen (the re-inserts a rebuild
   * triggers included): how many keys already in the tables had to move aside before the
   * arriving key found a free slot. The arriving key is never one of them — it is the insert
   * they moved for. `null` is an attempt that ran 2m hops without finding a gap, which ends in
   * a rebuild and has no placement at all.
   */
  moved: (number | null)[];
  slots: number;
}

/**
 * Cuckoo insertion written out from the listing the page displays, driven by the two hash
 * functions it exports: the arriving key takes its slot outright, whoever was sitting there goes
 * to its one other home, and a chain that runs out of hops is a cycle — both tables are emptied
 * under a fresh seed and everything is re-inserted. Nothing here reads the trace.
 */
function referenceCuckoo(input: CuckooInput): CuckooWalk {
  const slots = slotsPerTable(input.m);
  const keys = [...new Set(input.keys)].slice(0, 12);
  const tables = [
    new Array<number | null>(slots).fill(null),
    new Array<number | null>(slots).fill(null),
  ];
  const moved: (number | null)[] = [];
  const placed: number[] = [];
  let seed = 0;
  let rebuilds = 0;

  const insert = (key: number): boolean => {
    let cur = key;
    let displaced = 0;
    for (let step = 0; step < 2 * slots; step++) {
      const row = step % 2 === 0 ? 0 : 1;
      const slot = row === 0 ? h1(cur, seed, slots) : h2(cur, seed, slots);
      const table = tables[row] ?? [];
      const evicted = table[slot] ?? null;
      table[slot] = cur;
      if (evicted === null) {
        moved.push(displaced);
        return true;
      }
      displaced += 1; // the key that was sitting there is out of its slot, so it has moved
      cur = evicted;
    }
    moved.push(null);
    return false;
  };

  /** The page gives up after twelve fresh seeds; these inputs need one or two, or none. */
  const place = (key: number): void => {
    if (insert(key)) return;
    if (rebuilds >= 12) return;
    rebuilds += 1;
    const live = [...placed];
    for (const table of tables) table.fill(null);
    seed += 1;
    for (const k of live) place(k);
  };

  for (const key of keys) {
    placed.push(key);
    place(key);
  }
  return { moved, slots };
}

interface NarratedInsert {
  key: number;
  /**
   * What the sentence closing the attempt claims moved: the number in "N keys moved to make
   * room for one insert", 0 for a key that landed straight away, `null` for an attempt that
   * ended in a rebuild with nothing placed.
   */
  claimed: number | null;
  /** How many eviction sentences the page showed inside this attempt. */
  shown: number;
  /** The closing sentence itself, for the wording check and the failure message. */
  message: string;
}

/** Splits the narration into insert attempts, the way the page announces them. */
function narratedInserts(trace: Trace): NarratedInsert[] {
  const out: NarratedInsert[] = [];
  let open: NarratedInsert | null = null;
  for (const message of messages(trace)) {
    const started = /^insert\((\d+)\):/.exec(message);
    if (started) {
      if (open) out.push(open); // an attempt the page never closed; the comparison will say so
      open = { key: Number(started[1]), claimed: null, shown: 0, message: '' };
      continue;
    }
    if (!open) continue;
    if (message.includes('is thrown out')) {
      open.shown += 1;
      continue;
    }
    const stopped = /(\d+) keys? moved to make room for one insert\./.exec(message);
    if (stopped) {
      out.push({ ...open, claimed: Number(stopped[1]), message });
      open = null;
      continue;
    }
    if (message.includes('lands there straight away')) {
      out.push({ ...open, claimed: 0, message });
      open = null;
      continue;
    }
    // The hop limit: the chain never stopped, so the page rebuilds rather than narrating a
    // placement, and the attempt closes having claimed nothing.
    if (message.includes('going round in a') || message.includes('will not fit in')) {
      out.push({ ...open, claimed: null, message });
      open = null;
    }
  }
  if (open) out.push(open);
  return out;
}

describe('Cuckoo hashing', () => {
  it('leaves every key in one of its own two homes, under one set of hash functions', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const input = generateCuckooInput(seed);
      const grid = cells(lastOf(cuckooHashing.run(input)));
      const stored = grid.flat().filter((v): v is number => v !== null);
      expect(stored.slice().sort((a, b) => a - b)).toEqual([...input.keys].sort((a, b) => a - b));
      const consistent = Array.from({ length: 13 }, (_, s) => s).some((s) =>
        input.keys.every(
          (key) => grid[0]?.[h1(key, s, input.m)] === key || grid[1]?.[h2(key, s, input.m)] === key,
        ),
      );
      expect(consistent, `seed ${seed} placement matches h1/h2`).toBe(true);
    }
  });

  it('reaches an eviction cascade and a rebuild on every default input', () => {
    for (let seed = 0; seed <= 7; seed++) {
      const trace = cuckooHashing.run(generateCuckooInput(seed));
      const said = messages(trace);
      expect(
        said.some((m) => m.includes('thrown out')),
        `seed ${seed} evicts`,
      ).toBe(true);
      expect(
        said.some((m) => m.includes('going round in a')),
        `seed ${seed} hits a cycle`,
      ).toBe(true);
      expect(said.some((m) => m.includes('New hash functions'))).toBe(true);
      // A cascade, not a single displacement: at least three cells on one chain.
      const paths = trace.events.flatMap((e) => (e.type === 'pathCell' ? [e.cells.length] : []));
      expect(Math.max(0, ...paths), `seed ${seed} cascade length`).toBeGreaterThanOrEqual(3);
      // And drawn as it grows, one cell per hop, rather than appearing whole at the end.
      const grew = paths.some((n, i) => i > 0 && n >= 2 && n === (paths[i - 1] ?? 0) + 1);
      expect(grew, `seed ${seed} draws the chain hop by hop`).toBe(true);
    }
    const schemaDefault = { keys: [67, 99, 54, 51, 78, 13, 27, 19, 71], m: 8 };
    const said = messages(cuckooHashing.run(schemaDefault));
    expect(said.some((m) => m.includes('going round in a'))).toBe(true);
    expect(said.some((m) => m.includes('thrown out'))).toBe(true);
  });

  /**
   * "N keys moved to make room for one insert" counts the keys a chain displaced, and the
   * arriving key is not one of them: it is the insert they moved for. Counting it reads the
   * plainest cascade — one key pushed out of its slot — as two keys moving, which contradicts
   * the chain drawn beside the sentence, where exactly one key changes slot. The count is
   * re-derived here by replaying the displayed insert loop, and checked at every chain-stop
   * sentence of every run rather than at the first one; it is also checked against the page's
   * own eviction sentences, which are those same keys moving, drawn one hop at a time.
   */
  it('counts the keys a chain displaced, not the key that arrived', () => {
    const cases: [string, CuckooInput][] = [
      ...[1, 4, 9].map((seed): [string, CuckooInput] => [
        `seed ${String(seed)}`,
        generateCuckooInput(seed),
      ]),
      // A second table size, so the pin is not an accident of the eight slots the generator gives.
      ['ten keys in twelve slots', { keys: [31, 47, 58, 62, 73, 88, 91, 19, 24, 55], m: 12 }],
    ];
    const sentence = (n: number) =>
      `${n} key${n === 1 ? '' : 's'} moved to make room for one insert.`;
    const chains: number[] = [];
    for (const [where, input] of cases) {
      const { moved, slots } = referenceCuckoo(input);
      const trace = cuckooHashing.run(input);
      const inserts = narratedInserts(trace);
      // The same attempts in the same order, re-inserts after a rebuild included. Without this
      // the per-attempt checks below could be comparing the walk against a different insert.
      expect(
        inserts.map((i) => i.claimed),
        `${where}: keys moved, per insert attempt`,
      ).toEqual(moved);
      expect(
        moved.filter((c) => c !== null && c > 0).length,
        `${where} narrates at least one chain`,
      ).toBeGreaterThanOrEqual(1);

      for (const [index, insert] of inserts.entries()) {
        const expected = moved[index] ?? null;
        const at = `${where}: insert(${insert.key})`;
        if (expected === null) continue; // the hop limit: a rebuild, with no placement to narrate
        // The keys the page threw out, hop by hop, are the keys the sentence counts.
        expect(insert.shown, `${at} evictions drawn`).toBe(expected);
        if (expected === 0) {
          expect(insert.message, `${at} displaced nobody`).not.toContain('moved to make room');
          continue;
        }
        expect(insert.message, at).toContain(sentence(expected));
        chains.push(expected);
      }

      // The closing summary's "longest chain" is the neighbouring quantity and a different one:
      // a chain of length 1 is a plain placement, so it is one more than the most keys a single
      // insert displaced. Both are pinned, so correcting either cannot quietly shift the other.
      const placements = moved.filter((c): c is number => c !== null);
      const longest = Math.max(1, ...placements.map((c) => c + 1));
      const hops = moved.reduce<number>((sum, c) => sum + (c === null ? 2 * slots : c + 1), 0);
      const said = messages(trace);
      const summary = said[said.length - 1] ?? '';
      expect(summary, `${where}: longest chain`).toContain(`the longest chain ${longest} long`);
      expect(summary, `${where}: hops`).toContain(`${hops} hop${hops === 1 ? '' : 's'} in total`);
    }
    // Both wordings are exercised, so neither can pass vacuously: a chain that displaced a
    // single key, where the plural has to stay singular, and a cascade of several, where an
    // off-by-one is unmistakable.
    expect(Math.min(...chains), 'a chain that displaced one key').toBe(1);
    expect(Math.max(...chains), 'a real cascade').toBeGreaterThanOrEqual(3);
  });

  it('answers a lookup from exactly two slots, present or absent', () => {
    const trace = cuckooHashing.run(generateCuckooInput(3));
    const lookups = messages(trace).filter((m) => m.startsWith('lookup('));
    expect(lookups).toHaveLength(2);
    for (const m of lookups) expect(m).toMatch(/read T1 slot \d+ and T2 slot \d+/);
    expect(lookups.some((m) => m.includes('absent'))).toBe(true);
  });
});

/* ------------------------------------------------- shared page invariants */

describe('hash structure pages', () => {
  it('reference real source lines and run deterministically', () => {
    const pages: AlgorithmMeta[] = [bloomFilter, consistentHashing, cuckooHashing];
    for (const meta of pages) {
      for (let seed = 1; seed <= 5; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        expect(meta.run(input)).toEqual(trace);
      }
    }
  });

  it('survives degenerate input', () => {
    expect(() => bloomFilter.run({ items: '', queries: '', m: 8, k: 1 })).not.toThrow();
    expect(() => consistentHashing.run({ servers: 2, replicas: 1, keys: 4 })).not.toThrow();
    expect(() => cuckooHashing.run({ keys: [5, 5, 5], m: 4 })).not.toThrow();
  });
});
