import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSlotInput, slotSchema, type SlotInput } from './input';

const source = `read(a, at)    { return a[at]; }              // one multiply and add
write(a, at, v){ a[at] = v; }                 // the same arithmetic

insert(a, at, v) {
  for (let i = a.length; i > at; i--)         // make room, from the back
    a[i] = a[i - 1];
  a[at] = v;
}

remove(a, at) {
  for (let i = at; i < a.length - 1; i++)     // close the gap, from the front
    a[i] = a[i + 1];
  a.length--;
}
`;

export const staticArray = defineAlgorithm({
  id: 'static-array',
  name: 'Static array: read, write, insert, delete',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['indexing', 'shifting', 'contiguous'],
  source: { ts: source },
  inputSchema: slotSchema(),
  generateInput: (seed) => generateSlotInput(seed),
  run(input: SlotInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const at = Math.min(Math.max(0, input.at), Math.max(0, n - 1));
    const value = input.value;
    let shifts = 0;

    if (n === 0) {
      t.line(1).say('An empty array has no slot to work at.').note('empty');
      t.auxiliary('cost', 'map', { shifts: 0 });
      return t.finish();
    }

    // One phase per operation: read, write, insert and delete are what the run is made of.
    // `read` is at step 1, which the axis drops, so the ticks read write, insert, delete.
    t.line(1)
      .say(
        `The values sit one after another in memory, so the address of index ${String(at)} is ` +
          'just the start plus its index times the size of a value. That arithmetic takes the ' +
          `same time whatever the index is: reading gives ${String(t.get(at))} straight away.`,
      )
      .phase('read');
    t.highlight([at], 'found');
    t.pointer('at', at);
    t.auxiliary('cost', 'map', { operation: 'read', shifts: 0, total: 0 });

    t.line(2)
      .say(`Writing is the same arithmetic, so ${String(value)} goes into slot ${String(at)}.`)
      .phase('write');
    t.highlight([at], 'swap');
    t.set(at, value);
    t.auxiliary('cost', 'map', { operation: 'write', shifts: 0, total: 0 });

    t.line(5)
      .say(
        `Inserting is where contiguity costs. Slot ${String(at)} already holds something, so ` +
          'every value from there on has to move up one to make room — starting from the back, ' +
          'or each move would overwrite the next value before it had been copied.',
      )
      .phase('insert');
    t.highlight([], 'swap');
    // the new slot opens empty and the loop below fills it, so the move of the last value into
    // it is counted like every other shift rather than happening silently
    t.append(0);
    for (let i = n; i > at; i--) {
      t.line(6)
        .say(`Move ${String(t.get(i - 1))} up from ${String(i - 1)} to ${String(i)}.`)
        .highlight([i - 1, i], 'compare');
      t.set(i, t.get(i - 1));
      shifts++;
      t.auxiliary('cost', 'map', { operation: 'insert', shifts, total: shifts });
    }
    t.line(7)
      .say(`Room made, so ${String(value)} goes in at ${String(at)}.`)
      .highlight([at], 'found');
    t.set(at, value);
    t.highlight([], 'compare');
    t.auxiliary('cost', 'map', { operation: 'insert', shifts, total: shifts });

    const insertCost = shifts;
    t.line(11)
      .say(
        `Deleting undoes it, and costs the same: close the gap by moving every later value ` +
          'down one — this time from the front, for the same reason in reverse.',
      )
      .phase('delete');
    t.highlight([], 'found');
    for (let i = at; i < t.size() - 1; i++) {
      t.line(12)
        .say(`Move ${String(t.get(i + 1))} down from ${String(i + 1)} to ${String(i)}.`)
        .highlight([i, i + 1], 'compare');
      t.set(i, t.get(i + 1));
      shifts++;
      t.auxiliary('cost', 'map', {
        operation: 'delete',
        shifts: shifts - insertCost,
        total: shifts,
      });
    }
    t.line(13).say('The last slot is now a duplicate, so drop it.').highlight([], 'compare');
    t.removeLast();

    t.line(13)
      .say(
        `Back where we started. Reading and writing cost one step each; the insert moved ` +
          `${String(insertCost)} values and the delete moved ${String(shifts - insertCost)}. ` +
          'That is the trade a contiguous array makes: instant access, expensive middles.',
      )
      .pointer('at', null);
    t.markSorted([]);
    t.line(13).auxiliary('cost', 'map', {
      reads: 1,
      writes: 1,
      'insert shifts': insertCost,
      'delete shifts': shifts - insertCost,
    });
    return t.finish();
  },
});
