import { HashTracer } from '@/engine/tracer';
import { clampM, parseHashOps, type TableInput } from './ops';

export interface ProbeScheme {
  /** Slot for the i-th probe of `key` in a table of `m` slots. */
  probe: (key: number, i: number, m: number) => number;
  /** Rehash when size / m exceeds this after an insert. */
  maxLoad: number;
  /** The `probe` method line shown in the code panel. */
  probeLine: string;
  /** One-line explanation of the scheme used in narration. */
  describe: (key: number, m: number) => string;
}

/** Shared displayed source; line 4 is the probe method and differs per scheme. */
export function openSource(scheme: ProbeScheme): string {
  return `class OpenTable {
  slots: (number | null)[]; deleted: boolean[]; size = 0;
  constructor(m: number) { this.slots = Array(m).fill(null); this.deleted = Array(m).fill(false); }
  ${scheme.probeLine}
  insert(key: number): void {
    let free = -1;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.probe(key, i);
      if (this.slots[s] === key) return;
      if (this.deleted[s] && free < 0) free = s;
      if (this.slots[s] === null && !this.deleted[s]) { this.place(free < 0 ? s : free, key); return; }
    }
    if (free >= 0) { this.place(free, key); return; }
    this.rehash(); this.insert(key);
  }
  place(s: number, key: number): void {
    this.slots[s] = key; this.deleted[s] = false;
    if (++this.size > ${scheme.maxLoad} * this.slots.length) this.rehash();
  }
  search(key: number): boolean {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.probe(key, i);
      if (this.slots[s] === key) return true;
      if (this.slots[s] === null && !this.deleted[s]) return false;
    }
    return false;
  }
  delete(key: number): boolean {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.probe(key, i);
      if (this.slots[s] === key) { this.slots[s] = null; this.deleted[s] = true; this.size--; return true; }
      if (this.slots[s] === null && !this.deleted[s]) return false;
    }
    return false;
  }
  rehash(): void {
    const live = this.slots.filter((k) => k !== null);
    this.slots = Array(this.slots.length * 2).fill(null); this.deleted = this.slots.map(() => false); this.size = 0;
    for (const key of live) this.insert(key);
  }
}
`;
}

const L = {
  insert: 5,
  loop: 7,
  probe: 8,
  dup: 9,
  tomb: 10,
  empty: 11,
  useTomb: 13,
  full: 14,
  place: 17,
  placeLoad: 18,
  search: 20,
  searchHit: 23,
  searchMiss: 24,
  searchExhaust: 26,
  del: 28,
  delHit: 31,
  delMiss: 32,
  delExhaust: 34,
  rehashLive: 37,
  rehashNew: 38,
  rehashInsert: 39,
};

/** Runs an operation list on an open-addressing table with the given probe scheme. */
export function runOpen(input: TableInput, scheme: ProbeScheme) {
  const ops = parseHashOps(input.ops);
  const t = HashTracer.empty(clampM(input.m), 'open');
  const load = () => ({
    size: t.size,
    m: t.capacity,
    load: (t.size / t.capacity).toFixed(2),
    limit: scheme.maxLoad,
  });
  const at = (s: number): number | null => {
    const e = t.bucket(s)[0];
    return e ? Number(e.key) : null;
  };
  const isFree = (s: number) => at(s) === null && !t.isTombstone(s);
  t.line(3)
    .say(`An empty open-addressing table with ${t.capacity} slots.`)
    .auxiliary('load', 'map', load());

  // Depth rather than a flag: a re-insert during a rehash can itself trigger a rehash.
  let rehashDepth = 0;

  const place = (s: number, key: number) => {
    t.line(L.place)
      .say(`Place ${key} in slot ${s}${t.isTombstone(s) ? ', reusing the tombstone' : ''}.`)
      .insert(s, String(key), null);
    if (rehashDepth > 0) return;
    const alpha = t.size / t.capacity;
    t.line(L.placeLoad)
      .say(
        `Load factor ${t.size}/${t.capacity} = ${alpha.toFixed(2)}${alpha > scheme.maxLoad ? ` exceeds ${scheme.maxLoad}: rehash.` : ` stays within ${scheme.maxLoad}.`}`,
      )
      .auxiliary('load', 'map', load());
    if (alpha > scheme.maxLoad) rehash();
  };

  const insert = (key: number) => {
    let free = -1;
    const seq: number[] = [];
    t.line(L.insert)
      .say(`insert(${key}). ${scheme.describe(key, t.capacity)}`)
      .note('op');
    for (let i = 0; i < t.capacity; i++) {
      const s = scheme.probe(key, i, t.capacity);
      seq.push(s);
      t.pointer('i', s);
      // One narrated step per probe, carrying the arrows so they stay visible with the verdict.
      const verdict = (line: number, text: string) => {
        t.line(line)
          .say(`Probe ${i}: slot ${s}. ${text}`)
          .probe([...seq]);
      };
      if (at(s) === key) {
        t.highlightSlot([s], 'found');
        verdict(L.dup, `${key} is already here. Nothing to do.`);
        return;
      }
      if (t.isTombstone(s)) {
        if (free < 0) {
          free = s;
          verdict(
            L.tomb,
            `A tombstone: remember it, but keep probing in case ${key} is further along.`,
          );
        } else {
          verdict(L.tomb, `Another tombstone; slot ${free} is still the first one to reuse.`);
        }
        continue;
      }
      if (isFree(s)) {
        verdict(L.empty, `Empty, so ${key} is not in the table.`);
        place(free < 0 ? s : free, key);
        return;
      }
      verdict(L.loop, `Holds ${at(s) ?? ''}: taken.`);
    }
    if (free >= 0) {
      t.line(L.useTomb)
        .say(`Every probe hit something; use the first tombstone, slot ${free}.`)
        .note('tomb');
      place(free, key);
      return;
    }
    t.line(L.full)
      .say(`The probe sequence found no free slot: rehash, then insert again.`)
      .note('full');
    rehash();
    insert(key);
  };

  const find = (
    key: number,
    hitLine: number,
    missLine: number,
    exhaustLine: number,
  ): number | null => {
    const seq: number[] = [];
    // The search and delete loops have the same shape, two lines above their hit line.
    const loopLine = hitLine - 2;
    for (let i = 0; i < t.capacity; i++) {
      const s = scheme.probe(key, i, t.capacity);
      seq.push(s);
      t.pointer('i', s);
      const verdict = (line: number, text: string) => {
        t.line(line)
          .say(`Probe ${i}: slot ${s}. ${text}`)
          .probe([...seq]);
      };
      if (at(s) === key) {
        t.highlightSlot([s], 'found');
        verdict(hitLine, `Holds ${key}: found.`);
        return s;
      }
      if (isFree(s)) {
        t.highlightSlot([s], 'error');
        verdict(missLine, `Empty (not a tombstone), so ${key} cannot be further along: absent.`);
        return null;
      }
      verdict(
        loopLine,
        t.isTombstone(s) ? 'A tombstone: keep probing.' : `Holds ${at(s) ?? ''}: keep probing.`,
      );
    }
    // Only linear probing's sequence is a permutation of the slots; quadratic reaches just the
    // distinct values of (key + i * i) mod m — (m + 1) / 2 of them when m is prime, and no fixed
    // fraction of m otherwise — and double hashing repeats whenever the step shares a factor
    // with m. So the coverage is counted off the probes actually made rather than claimed.
    const touched = new Set(seq).size;
    t.line(exhaustLine)
      .say(
        `All ${t.capacity} probes hit an occupied slot or a tombstone without finding ${key}: ` +
          'absent. ' +
          (touched < t.capacity
            ? `They landed on only ${touched} of the ${t.capacity} slots: this sequence repeats ` +
              'rather than sweeping the table, and a slot it never visits could never have held ' +
              `${key}.`
            : `Between them they covered all ${t.capacity} slots, so there is nowhere left to look.`),
      )
      .note('exhaust');
    return null;
  };

  const rehash = () => {
    rehashDepth++;
    const live = t.entries().map((e) => Number(e.entry.key));
    const next = t.capacity * 2;
    t.line(L.rehashLive)
      .say(`Collect the ${live.length} live keys; tombstones are dropped.`)
      .highlightEntry(live.map(String), 'swap');
    t.pointer('i', null);
    t.line(L.rehashNew)
      .say(`Double the table to ${next} slots and re-insert every key.`)
      .resize(next);
    t.auxiliary('load', 'map', load());
    for (const key of live) {
      t.line(L.rehashInsert).say(`Re-insert ${key}.`).note('reinsert');
      insert(key);
    }
    rehashDepth--;
    t.line(L.rehashInsert)
      .say(`Rehash done: load factor ${(t.size / t.capacity).toFixed(2)}.`)
      .auxiliary('load', 'map', load());
  };

  for (const op of ops) {
    t.highlightSlot([], 'found');
    t.highlightSlot([], 'error');
    if (op.name === 'insert') {
      insert(op.key);
      t.auxiliary('result', 'map', { op: `insert ${op.key}` });
    } else if (op.name === 'search') {
      t.line(L.search)
        .say(`search(${op.key}). ${scheme.describe(op.key, t.capacity)}`)
        .note('op');
      const s = find(op.key, L.searchHit, L.searchMiss, L.searchExhaust);
      t.auxiliary('result', 'map', { op: `search ${op.key}`, found: s !== null });
    } else {
      t.line(L.del)
        .say(`delete(${op.key}). ${scheme.describe(op.key, t.capacity)}`)
        .note('op');
      const s = find(op.key, L.delHit, L.delMiss, L.delExhaust);
      if (s !== null) {
        t.line(L.delHit)
          .say(
            `Remove ${op.key} and leave a tombstone in slot ${s} so later probes keep going past it.`,
          )
          .remove(s, String(op.key));
        t.auxiliary('load', 'map', load());
      }
      t.auxiliary('result', 'map', { op: `delete ${op.key}`, removed: s !== null });
    }
  }
  t.pointer('i', null);
  t.highlightSlot([], 'found');
  t.highlightSlot([], 'error');
  const tombs = Array.from({ length: t.capacity }, (_, s) => t.isTombstone(s)).filter(
    Boolean,
  ).length;
  t.line(L.search)
    .say(
      `${ops.length} operations done: ${t.size} keys and ${tombs} tombstone${tombs === 1 ? '' : 's'} in ${t.capacity} slots, load factor ${(t.size / t.capacity).toFixed(2)}.`,
    )
    .auxiliary('load', 'map', load());
  return t.finish();
}
