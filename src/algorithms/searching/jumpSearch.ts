import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSearchInput, searchInputSchema } from './input';
import type { SearchInput } from './types';

const source = `function jumpSearch(a: number[], target: number): number {
  const n = a.length, step = Math.floor(Math.sqrt(n));
  let at = 0;
  while (at < n && a[Math.min(at + step, n) - 1] < target)
    at += step;                               // the whole block is too small: skip it
  for (let i = at; i < Math.min(at + step, n); i++)
    if (a[i] === target) return i;            // walk the one block that could hold it
  return -1;
}
`;

export const jumpSearch = defineAlgorithm({
  id: 'jump-search',
  name: 'Jump search',
  category: 'searching',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(√n)', worst: 'O(√n)' }, space: 'O(1)' },
  tags: ['requires-sorted', 'blocks', 'sqrt-decomposition'],
  source: { ts: source },
  inputSchema: searchInputSchema(true),
  generateInput: (seed) => generateSearchInput(seed, true),
  run(input: SearchInput) {
    const t = ArrayTracer.fromValues(input.values);
    const { target } = input;
    const n = t.size();

    if (n === 0) {
      t.line(2).say('An empty array holds nothing to find.').note('empty');
      t.auxiliary('search', 'map', { target, found: false });
      return t.finish();
    }

    const step = Math.max(1, Math.floor(Math.sqrt(n)));
    let at = 0;
    let probes = 0;
    const skipped: number[] = [];

    t.line(2)
      .say(
        `Binary search halves the range but has to land anywhere in it. Jump search only ever ` +
          `moves forward, in blocks of ⌊√${String(n)}⌋ = ${String(step)}. Checking the last value ` +
          'of a block says whether the target could be inside it.',
      )
      .auxiliary('search', 'map', { target, step, probes: 0 });

    // The run has two regimes, and where it changes from one to the other is the thing worth
    // marking: block probes that skip √n values at a time, and then a walk of the single block
    // that could hold the target. Naming each block instead would be one label per step.
    let opening = true;
    while (at < n) {
      const end = Math.min(at + step, n) - 1;
      probes++;
      t.line(4).say(`The block ${String(at)}–${String(end)} ends with ${String(t.get(end))}.`);
      if (opening) t.phase('blocks');
      opening = false;
      t.range('block', at, end);
      t.highlight([end], 'compare');
      t.auxiliary('search', 'map', { target, step, probes, block: `${String(at)}–${String(end)}` });

      if (t.get(end) >= target) break;

      for (let k = at; k <= end; k++) skipped.push(k);
      t.line(5)
        .say(
          `${String(t.get(end))} is still below ${String(target)}, so nothing in this block can ` +
            'be it. Skip the lot in one step.',
        )
        .highlight([...skipped], 'muted');
      at += step;
    }

    if (at >= n) {
      t.line(8)
        .say(
          `Every block ended below ${String(target)}, so it is past the end of the array and ` +
            'not here.',
        )
        .highlight([], 'compare');
      t.highlight(
        Array.from({ length: n }, (_, k) => k),
        'error',
      );
      t.line(8).auxiliary('search', 'map', { target, step, probes, found: false });
      return t.finish();
    }

    const end = Math.min(at + step, n) - 1;
    t.line(6)
      .say(
        `${String(t.get(end))} is at or past ${String(target)}, so if it is anywhere it is in ` +
          'this block. Now walk it one value at a time — the block is only √n long, which is ' +
          'why the walk is affordable.',
      )
      .phase('walk block');
    t.highlight([], 'compare');

    for (let i = at; i <= end; i++) {
      probes++;
      t.line(7)
        .say(`Is ${String(t.get(i))} the target?`)
        .highlight([i], 'compare');
      t.pointer('i', i);
      t.auxiliary('search', 'map', { target, step, probes });
      if (t.get(i) === target) {
        t.line(7)
          .say(`Yes: ${String(target)} is at index ${String(i)}, found in ${String(probes)} looks.`)
          .highlight([i], 'found');
        t.highlight([], 'compare');
        t.pointer('i', null);
        t.line(7).auxiliary('search', 'map', {
          target,
          step,
          probes,
          found: true,
          at: i,
          'of values': n,
        });
        return t.finish();
      }
    }

    t.line(8)
      .say(`The block that could have held ${String(target)} does not, so nothing else can either.`)
      .highlight([], 'compare');
    t.pointer('i', null);
    t.highlight(
      Array.from({ length: n }, (_, k) => k),
      'error',
    );
    t.line(8).auxiliary('search', 'map', { target, step, probes, found: false, 'of values': n });
    return t.finish();
  },
});
