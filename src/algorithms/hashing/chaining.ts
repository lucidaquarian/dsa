import { defineAlgorithm } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { clampM, generateTableInput, parseHashOps, tableSchema, type TableInput } from './ops';

const source = `class ChainedTable {
  buckets: number[][]; size = 0;
  constructor(m: number) { this.buckets = Array.from({ length: m }, () => []); }
  slot(key: number): number { return key % this.buckets.length; }
  insert(key: number): void {
    const chain = this.buckets[this.slot(key)];
    if (chain.includes(key)) return;
    chain.push(key);
    if (++this.size / this.buckets.length > 0.75) this.rehash();
  }
  search(key: number): boolean { return this.buckets[this.slot(key)].includes(key); }
  delete(key: number): boolean {
    const chain = this.buckets[this.slot(key)];
    const i = chain.indexOf(key);
    if (i < 0) return false;
    chain.splice(i, 1); this.size--; return true;
  }
  rehash(): void {
    const old = this.buckets.flat();
    this.buckets = Array.from({ length: this.buckets.length * 2 }, () => []);
    this.size = 0;
    for (const key of old) this.insert(key);
  }
}
`;

export const MAX_LOAD = 0.75;

export const hashChaining = defineAlgorithm({
  id: 'hash-chaining',
  name: 'Separate chaining',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(1 + α)', worst: 'O(n)' }, space: 'O(n + m)' },
  tags: ['chaining', 'insert', 'search', 'delete', 'load-factor', 'rehash'],
  source: { ts: source },
  inputSchema: tableSchema(
    5,
    'insert 12, insert 17, insert 22, insert 8, search 22, delete 17, search 17, insert 31, insert 4',
  ),
  generateInput: (seed) => generateTableInput(seed, [4, 5, 7]),
  run(input: TableInput) {
    const ops = parseHashOps(input.ops);
    const t = HashTracer.empty(clampM(input.m), 'chaining');
    const load = () => ({
      size: t.size,
      m: t.capacity,
      load: (t.size / t.capacity).toFixed(2),
      limit: MAX_LOAD,
    });
    const slotOf = (key: number) => key % t.capacity;
    const walk = (key: number, line: number): { slot: number; found: boolean } => {
      const slot = slotOf(key);
      t.line(4).say(`h(${key}) = ${key} mod ${t.capacity} = ${slot}.`).pointer('h', slot);
      t.highlightSlot([slot], 'active');
      for (const e of t.bucket(slot)) {
        const hit = e.key === String(key);
        t.line(line)
          .say(hit ? `${e.key} is the key we want.` : `${e.key} ≠ ${key}: move along the chain.`)
          .highlightEntry([e.key], hit ? 'found' : 'compare');
        if (hit) return { slot, found: true };
      }
      t.highlightEntry([], 'compare');
      return { slot, found: false };
    };
    t.line(3).say(`An empty table with ${t.capacity} buckets.`).auxiliary('load', 'map', load());
    const insert = (key: number, rehashing: boolean) => {
      const { slot, found } = walk(key, 7);
      if (found) {
        t.line(7).say(`${key} is already stored. Nothing to do.`).highlightEntry([], 'found');
        return;
      }
      t.line(8)
        .say(
          `Append ${key} to bucket ${slot}${t.bucket(slot).length > 0 ? ' behind the existing entries' : ''}.`,
        )
        .insert(slot, String(key), null);
      if (rehashing) return;
      const alpha = t.size / t.capacity;
      t.line(9)
        .say(
          `Load factor ${t.size}/${t.capacity} = ${alpha.toFixed(2)}${alpha > MAX_LOAD ? ` exceeds ${MAX_LOAD}: rehash.` : ` stays within ${MAX_LOAD}.`}`,
        )
        .auxiliary('load', 'map', load());
      if (alpha > MAX_LOAD) rehash();
    };
    const rehash = () => {
      const old = t.entries().map((e) => Number(e.entry.key));
      const next = t.capacity * 2;
      t.line(19)
        .say(`Collect the ${old.length} stored keys.`)
        .highlightEntry(old.map(String), 'swap');
      t.line(20).say(`Double the table to ${next} buckets and re-insert every key.`).resize(next);
      t.auxiliary('load', 'map', load());
      for (const key of old) {
        t.line(22).say(`Re-insert ${key}.`).note('reinsert');
        insert(key, true);
      }
      t.line(22)
        .say(`Rehash done: load factor ${(t.size / t.capacity).toFixed(2)}.`)
        .auxiliary('load', 'map', load());
    };
    for (const op of ops) {
      t.highlightEntry([], 'found');
      t.highlightSlot([], 'error');
      if (op.name === 'insert') {
        t.line(5).say(`insert(${op.key}).`).note('op');
        insert(op.key, false);
        t.auxiliary('result', 'map', { op: `insert ${op.key}` });
      } else if (op.name === 'search') {
        t.line(11).say(`search(${op.key}).`).note('op');
        const { found } = walk(op.key, 11);
        t.line(11)
          .say(found ? `Found ${op.key}.` : `Reached the end of the chain: ${op.key} is absent.`)
          .auxiliary('result', 'map', { op: `search ${op.key}`, found });
        if (!found) t.highlightSlot([slotOf(op.key)], 'error');
      } else {
        t.line(13).say(`delete(${op.key}).`).note('op');
        const { slot, found } = walk(op.key, 14);
        if (found) {
          t.line(16)
            .say(`Unlink ${op.key} from bucket ${slot}. Size ${t.size - 1}.`)
            .remove(slot, String(op.key));
          t.auxiliary('load', 'map', load());
        } else {
          t.line(15).say(`${op.key} is not in the table.`).highlightSlot([slot], 'error');
        }
        t.auxiliary('result', 'map', { op: `delete ${op.key}`, removed: found });
      }
    }
    t.pointer('h', null);
    t.highlightSlot([], 'active');
    t.highlightSlot([], 'error');
    t.highlightEntry([], 'compare');
    t.highlightEntry([], 'found');
    t.line(11)
      .say(
        `${ops.length} operations done: ${t.size} keys in ${t.capacity} buckets, load factor ${(t.size / t.capacity).toFixed(2)}.`,
      )
      .auxiliary('load', 'map', load());
    return t.finish();
  },
});
