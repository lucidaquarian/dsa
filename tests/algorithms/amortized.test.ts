import { describe, expect, it } from 'vitest';
import { amortizedDoubling } from '@/algorithms/complexity/amortizedDoubling';
import { amortizedUnionFind } from '@/algorithms/complexity/amortizedUnionFind';
import {
  CHARGE,
  generateAmortizedInput,
  generateFindInput,
  predictedHops,
  queryOrder,
  referenceCosts,
  type AmortizedInput,
  type FindInput,
} from '@/algorithms/complexity/amortizedInput';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastArray = (trace: Trace<'array'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastGraph = (trace: Trace<'graph'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const aux = (state: { auxiliary: Record<string, { state: unknown }> }, name: string): unknown =>
  state.auxiliary[name]?.state;

/**
 * The cost reported for each find, in order, keyed by which find it was. The first report for a
 * given find is the real one: the page reports again at the end with the counters reset, and
 * keeping the last would read that closing frame instead.
 */
function costPerFind(trace: Trace<'graph'>): Map<number, number> {
  const seen = new Map<number, number>();
  for (const snapshot of trace.snapshots) {
    const cost = aux(snapshot, 'cost') as Record<string, number> | undefined;
    const done = cost?.['finds so far'] ?? 0;
    if (cost === undefined || done === 0 || seen.has(done)) continue;
    seen.set(done, cost['this find'] ?? -1);
  }
  return seen;
}

describe('Amortised cost of a growing array', () => {
  const bars = (input: AmortizedInput): number[] =>
    lastArray(amortizedDoubling.run(input)).elements.map((e) => e.value);

  it('draws one bar per push, each the cost a second implementation counts', () => {
    for (const growth of ['double', 'add one'])
      for (let pushes = 4; pushes <= 20; pushes += 3)
        for (const capacity of [1, 2, 4]) {
          const input: AmortizedInput = { pushes, growth, capacity };
          expect(bars(input), `${growth} ${String(pushes)}/${String(capacity)}`).toEqual(
            referenceCosts(pushes, growth === 'add one' ? 'add one' : 'double', capacity),
          );
        }
  });

  it('costs what the closed form says, which is where O(1) amortised comes from', () => {
    // Stated from the arithmetic rather than read back out of the page: starting from capacity 1,
    // doubling copies 1 + 2 + 4 + ... elements, a geometric series that sums to under 2n however
    // many pushes there are. The n writes bring the total under 3n, which is the charge.
    for (let pushes = 4; pushes <= 24; pushes++) {
      const total = bars({ pushes, growth: 'double', capacity: 1 }).reduce((a, b) => a + b, 0);
      expect(total, `${String(pushes)} pushes`).toBeLessThan(CHARGE * pushes);
      expect(total).toBeGreaterThanOrEqual(pushes);
    }
  });

  it('costs the triangle when the store grows by one, which is where it comes apart', () => {
    // From capacity 1 the k-th push copies k-1 elements and writes one, so the costs are
    // 1, 2, 3, ... and the total is the triangle n(n+1)/2: quadratic, and no fixed charge covers it.
    for (let pushes = 4; pushes <= 20; pushes++) {
      const costs = bars({ pushes, growth: 'add one', capacity: 1 });
      expect(costs, `${String(pushes)} pushes`).toEqual(
        Array.from({ length: pushes }, (_, i) => i + 1),
      );
      expect(costs.reduce((a, b) => a + b, 0)).toBe((pushes * (pushes + 1)) / 2);
    }
  });

  it('keeps the bank solvent under doubling and lets it go negative under add-one', () => {
    // The accounting method is the actual proof, and this is the whole of it: a charge of 3 per
    // push covers every push in advance under doubling, and does not under add-one.
    const solvent = (input: AmortizedInput): boolean =>
      (aux(lastArray(amortizedDoubling.run(input)), 'per push') as Record<string, unknown>)[
        'went negative'
      ] === 'no';
    for (let pushes = 4; pushes <= 24; pushes++)
      expect(solvent({ pushes, growth: 'double', capacity: 1 }), String(pushes)).toBe(true);
    expect(solvent({ pushes: 12, growth: 'add one', capacity: 1 })).toBe(false);
  });

  const closing = (input: AmortizedInput): string => {
    const said = amortizedDoubling
      .run(input)
      .events.flatMap((e) => (e.message === undefined ? [] : [e.message]));
    return said[said.length - 1] ?? '';
  };

  it('closes on what the run did, not on which growth rule was picked', () => {
    // The closing sentence was hard-coded on the growth rule, so "add one" always announced the
    // triangle and a bank gone negative. With room to spare neither need happen: 4 pushes into
    // room for 4 resize nothing, and 6 pushes into room for 4 end 3 in credit. Every pair here is
    // reachable from the controls, and the sentence has to agree with the bars and the bank.
    for (let pushes = 4; pushes <= 24; pushes++)
      for (const capacity of [1, 2, 3, 4]) {
        const input: AmortizedInput = { pushes, growth: 'add one', capacity };
        const where = `${String(pushes)}/${String(capacity)}`;
        const costs = bars(input);
        const ledger = aux(lastArray(amortizedDoubling.run(input)), 'per push') as Record<
          string,
          unknown
        >;
        const text = closing(input);
        expect(text.includes('bank went negative'), `${where} bank`).toBe(
          ledger['went negative'] === 'yes',
        );
        // 1 + 2 + … + n only from capacity 1; any spare room at the start makes the first few
        // pushes cost 1 and the costs no longer a triangle.
        expect(text.includes('1 + 2 + … + n'), `${where} triangle`).toBe(
          costs.every((cost, i) => cost === i + 1),
        );
        expect(text.includes('still climbing'), `${where} climbing`).toBe(
          costs.some((cost) => cost > 1),
        );
      }
  });

  it('names the real jump and the real top bar, and the run really does climb by one', () => {
    // The clause that had to be rewritten twice. "Every push costs one more than the push before
    // it" was false at the jump itself: the first push to find the store full goes from 1 to
    // capacity + 1, which is a jump of capacity, not of one. The sentence now names that push, so
    // both numbers it quotes have to be the numbers on the canvas.
    for (let pushes = 4; pushes <= 24; pushes++)
      for (const capacity of [1, 2, 3, 4]) {
        const input: AmortizedInput = { pushes, growth: 'add one', capacity };
        const costs = bars(input);
        const where = `${String(pushes)}/${String(capacity)}`;
        const first = costs.findIndex((cost) => cost > 1);
        if (first < 0) continue; // never resized; the no-resize branch covers that run
        const text = closing(input);
        expect(costs[first], `${where}: the jump is capacity + 1`).toBe(capacity + 1);
        expect(text, `${where}: names the jump`).toContain(`costs ${String(capacity + 1)}`);
        if (capacity > 1) {
          expect(text, `${where}: names the top bar`).toContain(
            `up to ${String(costs[costs.length - 1])} on the last one`,
          );
        }
        // And from the jump onwards it really is one more each time, which is what makes the
        // closing clause true rather than nearly true.
        for (let i = first + 1; i < costs.length; i++) {
          expect(costs[i], `${where}: cost ${String(i)} is one more than the last`).toBe(
            (costs[i - 1] ?? 0) + 1,
          );
        }
      }
  });

  it('says nothing about either growth rule when the store never fills', () => {
    // The one run in the schema that resizes nothing. Doubling and adding one cost the same here,
    // so the page has no business claiming anything about the one it was handed.
    for (const growth of ['add one', 'double']) {
      const text = closing({ pushes: 4, growth, capacity: 4 });
      expect(text, growth).toContain('the store never filled');
      expect(text, growth).toContain('cannot tell doubling and adding one apart');
      expect(text, growth).not.toContain('went negative');
      expect(text, growth).not.toContain('1 + 2 + … + n');
    }
  });

  it('spikes exactly at the resizes and nowhere else', () => {
    // The picture the page exists for: rare tall bars among cheap ones. A spike is a bar above 1,
    // and under doubling from capacity 1 they land at pushes 2, 3, 5, 9, 17 — one past each power
    // of two, which is where the store fills.
    const costs = bars({ pushes: 20, growth: 'double', capacity: 1 });
    const spikes = costs.flatMap((cost, i) => (cost > 1 ? [i] : []));
    expect(spikes).toEqual([1, 2, 4, 8, 16]);
  });

  it('says "pushes", not "pushs"', () => {
    // The plural helper's default is the word plus an s, which is wrong for this noun and was
    // wrong on screen before anyone read the page. The catalogue-wide invariant does not catch it,
    // because it only rejects "1 pushes" and never sees the malformed plural at all.
    const closing = amortizedDoubling.run({ pushes: 14, growth: 'double', capacity: 1 }).events;
    const said = closing.flatMap((e) => (e.message === undefined ? [] : [e.message]));
    expect(said.some((m) => m.includes('14 pushes'))).toBe(true);
    expect(said.some((m) => m.includes('pushs'))).toBe(false);
  });

  it('never generates an input that hides the spikes', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateAmortizedInput(seed);
      const costs = bars(input);
      expect(costs.filter((c) => c > 1).length, `seed ${String(seed)}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const input = generateAmortizedInput(seed);
      const a = amortizedDoubling.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(amortizedDoubling.run(input).events));
      expectValidLineReferences(amortizedDoubling, a);
    }
    for (const growth of ['double', 'add one'])
      expectValidLineReferences(
        amortizedDoubling,
        amortizedDoubling.run({ pushes: 4, growth, capacity: 4 }),
      );
  });
});

describe('Why path compression pays for itself', () => {
  const hopsOf = (input: FindInput): number =>
    (aux(lastGraph(amortizedUnionFind.run(input)), 'cost') as Record<string, number>)[
      'hops so far'
    ] ?? -1;

  it('costs what the shape of the chain says it must, with and without compression', () => {
    // predictedHops is arithmetic on the starting chain, not a second walk: element x starts at
    // depth x, and after one compressing find everything points at the root.
    for (let n = 4; n <= 12; n++) {
      expect(hopsOf({ n, compress: 'on' }), `n=${String(n)} on`).toBe(predictedHops(n, true));
      expect(hopsOf({ n, compress: 'off' }), `n=${String(n)} off`).toBe(predictedHops(n, false));
    }
  });

  it('makes every find after the first cost one hop', () => {
    // This is the amortised claim itself, and it is a stronger statement than the total: not
    // "the average is small" but "one call bought the cheapness of all the rest".
    for (let n = 6; n <= 12; n++) {
      const each = costPerFind(amortizedUnionFind.run({ n, compress: 'on' }));
      expect(each.get(1), `n=${String(n)} first find`).toBe(n - 1);
      expect(each.size).toBe(queryOrder(n).length);
      for (const [done, hops] of each) if (done > 1) expect(hops, `find ${String(done)}`).toBe(1);
    }
  });

  it('leaves the chain as deep as it found it when compression is off', () => {
    // Otherwise the two runs would not be pricing the same thing.
    for (let n = 6; n <= 12; n++) {
      // Query k (1-based) is on element n - k, which sits at depth n - k the whole way through.
      const perFind = costPerFind(amortizedUnionFind.run({ n, compress: 'off' }));
      expect(perFind.size).toBe(queryOrder(n).length);
      for (const [k, hops] of perFind) expect(hops, `n=${String(n)} find ${String(k)}`).toBe(n - k);
    }
  });

  it('is cheaper with compression than without, on every size', () => {
    for (let n = 5; n <= 12; n++)
      expect(hopsOf({ n, compress: 'on' }), `n=${String(n)}`).toBeLessThan(
        hopsOf({ n, compress: 'off' }),
      );
  });

  it('draws the flattening it claims: every element ends up pointing at the root', () => {
    const n = 9;
    const last = lastGraph(amortizedUnionFind.run({ n, compress: 'on' }));
    const parents = new Map(Object.values(last.edges).map((e) => [e.from, e.to]));
    // Only the elements the queries reached are flattened; the ones below the deepest query were
    // already walked through by it, so on this chain that is all of them but the root.
    for (let i = 1; i < n; i++)
      expect(parents.get(`n${String(i)}`), `element ${String(i)}`).toBe('n0');
    const deep = lastGraph(amortizedUnionFind.run({ n, compress: 'off' }));
    const kept = new Map(Object.values(deep.edges).map((e) => [e.from, e.to]));
    for (let i = 1; i < n; i++)
      expect(kept.get(`n${String(i)}`), `uncompressed ${String(i)}`).toBe(`n${String(i - 1)}`);
  });

  it('only ever queries elements that are not already the root', () => {
    // A query on the root would cost nothing and quietly flatter the average.
    for (let n = 4; n <= 12; n++) for (const x of queryOrder(n)) expect(x).toBeGreaterThan(0);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const input = generateFindInput(seed);
      const a = amortizedUnionFind.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(amortizedUnionFind.run(input).events));
      expectValidLineReferences(amortizedUnionFind, a);
    }
    for (const compress of ['on', 'off'])
      expectValidLineReferences(amortizedUnionFind, amortizedUnionFind.run({ n: 4, compress }));
  });
});
