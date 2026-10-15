import { describe, expect, it } from 'vitest';
import { bitMaskOps } from '@/algorithms/bits/bitMaskOps';
import { bitTricks } from '@/algorithms/bits/bitTricks';
import { WIDTH, bitsOf } from '@/algorithms/bits/input';
import { bloomFilter, bloomPositions } from '@/algorithms/hashing/bloomFilter';
import { moduloOwner, ringHash } from '@/algorithms/hashing/consistentHashing';
import { linearScheme } from '@/algorithms/hashing/linearProbing';
import type { ProbeScheme } from '@/algorithms/hashing/openShared';
import { quadraticProbing, quadraticScheme } from '@/algorithms/hashing/quadraticProbing';
import { linearProbing } from '@/algorithms/hashing/linearProbing';
import { consistentHashing } from '@/algorithms/hashing/consistentHashing';
import type { Trace } from '@/engine/trace';

/**
 * Sentences said of every run that only some runs make true.
 *
 * Six pages opened or closed a step with a universal — "every value here appears twice except
 * one", "every slot was probed", "every remainder changes when n does", "no single item set them
 * all", "the two rows already agree", "setting, clearing and toggling change that one column".
 * Each is true of some run the page can show, and false of another its editor accepts — the
 * Bloom filter's of the input the page opens with: a list that is not paired, a probe sequence
 * that repeats, a bit already holding what the operation wants, a false positive one item had
 * covered by itself. Three of them are contradicted by another sentence on the same screen —
 * `bit-mask-ops` promises a column will change and then counts 0 changed; `bit-tricks` promises
 * one lone value and then reports three; the XOR swap says the rows agree while the grid above it
 * shows them differing in three columns.
 *
 * That is the class: a claim quantified over all runs, checked against the one run the author
 * had in front of them. `claimsTheRunSupports.test.ts` pins sentences whose numbers were simply
 * wrong; these numbers are right, and it is the quantifier that is not. The seeded suites cannot
 * see them, because a generator that searches for a good demonstration input searches, by
 * construction, for exactly the input that makes the overstatement true.
 *
 * Every case here derives its truth from a second implementation of the definition — the probe
 * arithmetic, `moduloOwner`, a fresh multiplicity count, a fresh first-setter map — or from the
 * trace's own snapshot, never from the sentence. Each also pins the opposite direction, because
 * deleting the claim would otherwise pass.
 */

const messages = (trace: Trace): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

/* --------------------------------------------- Set, clear, toggle and check a bit */

/** `maskOps` straight from the operators, so the page's own `result` is not the reference. */
const maskResult = (n: number, position: number, action: string): number => {
  const mask = 1 << position;
  if (action === 'set') return n | mask;
  if (action === 'clear') return n & ~mask;
  if (action === 'toggle') return n ^ mask;
  return n & mask;
};

describe('Set, clear, toggle and check a bit: the column it promises to change', () => {
  /**
   * The opening says setting, clearing and toggling "change that one column". For a bit already
   * holding what the operation wants the number comes out identical, and the closing step on the
   * same run counts 0 columns changed. The generator skips those positions deliberately, so only
   * a hand-typed input reaches the contradiction.
   */
  it('promises a change only on the runs where the number changes', () => {
    for (const action of ['set', 'clear', 'toggle']) {
      for (const n of [0, 8, 180, 247, 255]) {
        for (const position of [0, 3, 7]) {
          const where = `${action} bit ${String(position)} of ${String(n)}`;
          const result = maskResult(n, position, action);
          const changed = bitsOf(n).filter((bit, i) => bit !== bitsOf(result)[i]).length;
          const said = messages(bitMaskOps.run({ n, position, action }));
          const opening = said[0] ?? '';
          const closing = said[said.length - 1] ?? '';

          // The closing's own count, as an anchor: the two sentences have to agree on one run.
          expect(Number(/and (\d+) columns? changed/.exec(closing)?.[1] ?? -1), where).toBe(
            changed,
          );
          expect(opening.includes('change that one column'), where).toBe(changed > 0);
          // And the no-op run has to say so, so that dropping the distinction fails too.
          if (changed === 0) expect(opening, where).toMatch(/comes out unchanged/);
        }
      }
    }
  });

  it('still leaves the check wording alone, which keeps the other seven columns out of it', () => {
    const opening = messages(bitMaskOps.run({ n: 255, position: 3, action: 'check' }))[0] ?? '';
    expect(opening).toMatch(/throws the other seven away/);
    expect(opening).not.toMatch(/exactly as they were/);
  });
});

/* ------------------------------------------------------------- Bit tricks: single number */

/** The multiplicity table, counted here rather than read off the page. */
const oddValues = (values: number[]): number[] => {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].filter(([, c]) => c % 2 === 1).map(([v]) => v);
};

const xorAll = (values: number[]): number => values.reduce((acc, v) => acc ^ v, 0);

describe('Bit tricks: how many values the list actually leaves unpaired', () => {
  /**
   * `trickSchema` declares 1 to 9 values in [1, 60] with no pairing rule, so an unpaired list
   * arrives from the editor and from a shared URL. The opening claimed one lone value on every
   * one of them while the closing, which counts, reported three.
   */
  const opening = (values: number[]): string =>
    messages(bitTricks.run({ trick: 'single number', values }))[0] ?? '';

  it('names the values that are really unpaired, however many there are', () => {
    for (const values of [
      [4, 1, 2, 1, 2],
      [1, 1, 1, 1, 3],
      [1, 2, 3],
      [1, 2, 3, 5],
      [1, 1, 2, 2],
    ]) {
      const where = values.join(',');
      const odd = oddValues(values);
      const said = opening(values);
      expect(said, where).not.toMatch(/appears twice except one/);
      if (odd.length === 1) {
        expect(Number(/except (\d+)\./.exec(said)?.[1] ?? -1), where).toBe(odd[0]);
      } else if (odd.length === 0) {
        // Nothing is unpaired, so there is no lone value to promise, and the total is 0.
        expect(xorAll(values), where).toBe(0);
        expect(said, where).toMatch(/come back to 0/);
      } else {
        const listed = (/\(([\d, ]+)\)/.exec(said)?.[1] ?? '').split(', ').map(Number);
        expect(
          [...listed].sort((a, b) => a - b),
          where,
        ).toEqual([...odd].sort((a, b) => a - b));
      }
    }
  });

  it('claims nothing about whether the total avoids the values it names', () => {
    // 1 ^ 2 ^ 3 = 0, so the total over [1, 2, 3, 5] is 5 — one of the four unpaired values. Any
    // wording that promised "their combination rather than one of them" would be false here.
    const values = [1, 2, 3, 5];
    expect(oddValues(values).sort((a, b) => a - b)).toEqual(values);
    expect(oddValues(values)).toContain(xorAll(values));
    expect(opening(values)).not.toMatch(/rather than on one of them|not one of them/);
  });

  it('keeps the lone-value promise on a list that really has one', () => {
    expect(opening([4, 1, 2, 1, 2])).toMatch(/except 4\./);
  });
});

/* -------------------------------------------------------------------- Bit tricks: swap */

describe('Bit tricks: the XOR swap step that writes nothing', () => {
  /**
   * The middle step of the swap writes no cell when b already shows the value it is about to be
   * given, which happens when a and b start out equal. The sentence explaining the non-event said
   * "the two rows already agree" — and at that moment row a has been rewritten to 0 while row b
   * still holds the original, so they disagree in every column where it had a 1.
   */
  const rowValue = (cells: readonly (number | string | null)[] | undefined): number => {
    let value = 0;
    for (let i = 0; i < WIDTH; i++) value += Number(cells?.[i] ?? 0) * 2 ** (WIDTH - 1 - i);
    return value;
  };

  it('does not say the rows agree at a snapshot where they differ', () => {
    const trace = bitTricks.run({ trick: 'swap', values: [7, 7] });
    const at = trace.events.flatMap((e, i) =>
      e.message?.includes('no column changes') === true ? [i] : [],
    );
    expect(at).toHaveLength(1);
    const index = at[0] ?? -1;
    const snapshot = trace.snapshots[index];
    const a = rowValue(snapshot?.cells[0]);
    const b = rowValue(snapshot?.cells[1]);
    // The grid the reader is looking at, read back by place value: 0 against the original 7.
    expect(a).toBe(0);
    expect(b).toBe(7);
    expect(a).not.toBe(b);
    const said = trace.events[index]?.message ?? '';
    expect(said).not.toMatch(/rows already agree/);
    // The explanation has to survive: the row that is being rewritten, and to what.
    expect(said).toMatch(/row b already shows 7/);
  });

  it('reaches that step only when the two numbers start out equal', () => {
    const said = messages(bitTricks.run({ trick: 'swap', values: [12, 5] }));
    expect(said.filter((m) => m.includes('no column changes'))).toEqual([]);
  });
});

/* ------------------------------------------------------- Open addressing: probe coverage */

/** The slots i = 0 .. m - 1 of the sequence reach, from the scheme's own arithmetic. */
const probedSlots = (scheme: ProbeScheme, key: number, m: number): Set<number> =>
  new Set(Array.from({ length: m }, (_, i) => scheme.probe(key, i, m)));

describe('Open addressing: how much of the table an exhausted probe sequence saw', () => {
  /**
   * `find` gives up after m probes and said "Every slot was probed". Only linear probing's
   * sequence is a permutation of the slots; `(key + i * i) % m` repeats, so at m = 3 it reaches
   * two slots and the third is never looked at. The claim and the counter-example are both inside
   * the editor's range for m.
   */
  const exhaustMessage = (said: string[]): string =>
    said.find((m) => /^All \d+ probes hit/.test(m)) ?? '';

  /** The slots the run itself reports probing, after the last search began. */
  const reportedProbes = (said: string[]): Set<number> => {
    const from = said.map((m) => m.startsWith('search(')).lastIndexOf(true);
    return new Set(
      said.slice(from).flatMap((m) => {
        const hit = /^Probe \d+: slot (\d+)\./.exec(m);
        return hit ? [Number(hit[1])] : [];
      }),
    );
  };

  it('reports the slots a repeating sequence missed instead of claiming it swept the table', () => {
    const said = messages(
      quadraticProbing.run({ m: 3, ops: 'insert 3, delete 3, insert 4, delete 4, search 3' }),
    );
    const expected = probedSlots(quadraticScheme, 3, 3);
    expect(expected.size).toBe(2);
    expect([...reportedProbes(said)].sort()).toEqual([...expected].sort());
    const exhaust = exhaustMessage(said);
    expect(exhaust).not.toMatch(/Every slot was probed/);
    expect(exhaust).not.toMatch(/covered all/);
    const only = /only (\d+) of the (\d+) slots/.exec(exhaust);
    expect(Number(only?.[1] ?? -1)).toBe(expected.size);
    expect(Number(only?.[2] ?? -1)).toBe(3);
  });

  it('still says the table was covered when the sequence really is a permutation', () => {
    const said = messages(
      linearProbing.run({
        m: 3,
        ops: 'insert 5, delete 5, insert 4, delete 4, insert 3, search 7',
      }),
    );
    const expected = probedSlots(linearScheme, 7, 3);
    expect(expected.size).toBe(3);
    expect([...reportedProbes(said)].sort()).toEqual([...expected].sort());
    expect(exhaustMessage(said)).toMatch(/covered all 3 slots/);
  });
});

/* ------------------------------------------------------------------ Consistent hashing */

describe('Consistent hashing: what modulo placement really does to a key', () => {
  /**
   * The churn comparison explained its own number with "every remainder changes when n does". At
   * two servers the five keys that move under `hash(key) % n` are exactly the five whose remainder
   * does not change, and the three whose remainder does change are the three that stay put: the
   * clause is not merely unquantified, it is backwards.
   */
  const CHURN =
    /^Server ([A-Z]) (left|joined): \d+ keys? of \d+ changed server\. Placing the same keys with hash\(key\) % n would have moved (\d+) keys?,/;

  const churnSteps = (servers: number, keys: number) =>
    messages(consistentHashing.run({ servers, replicas: 3, keys })).flatMap((m) => {
      const hit = CHURN.exec(m);
      return hit === null
        ? []
        : [{ said: m, server: hit[1] ?? '', what: hit[2] ?? '', reported: Number(hit[3]) }];
    });

  it('counts the keys modulo placement moves, and explains it without claiming every remainder changes', () => {
    for (const servers of [2, 4]) {
      const keyNames = Array.from({ length: 8 }, (_, i) => `k${String(i)}`);
      const steps = churnSteps(servers, 8);
      expect(
        steps.map((s) => s.what),
        `servers ${String(servers)}`,
      ).toEqual(['left', 'joined']);
      // Rebuild the two server lists the page compares, from the letters it names in order.
      let list = ['A', 'B', 'C', 'D', 'E'].slice(0, servers);
      for (const step of steps) {
        const where = `servers ${String(servers)}, ${step.server} ${step.what}`;
        const next =
          step.what === 'left' ? list.filter((s) => s !== step.server) : [...list, step.server];
        const moved = keyNames.filter((k) => moduloOwner(k, list) !== moduloOwner(k, next));
        expect(step.reported, where).toBe(moved.length);
        expect(step.said, where).not.toMatch(/every remainder changes/);
        list = next;
      }
    }
  });

  it('moves the keys whose remainder stayed the same, and leaves the ones whose changed', () => {
    const keyNames = Array.from({ length: 8 }, (_, i) => `k${String(i)}`);
    const before = ['A', 'B'];
    const after = ['B'];
    const remainderChanged = keyNames.filter(
      (k) => ringHash(k) % before.length !== ringHash(k) % after.length,
    );
    const serverChanged = keyNames.filter((k) => moduloOwner(k, before) !== moduloOwner(k, after));
    expect(remainderChanged.length).toBeGreaterThan(0);
    expect(serverChanged.length).toBeGreaterThan(0);
    // Disjoint: no key both changed remainder and changed server, which is the fact that makes
    // "every remainder changes when n does" indefensible as the reason five keys moved.
    expect(serverChanged.filter((k) => remainderChanged.includes(k))).toEqual([]);
  });
});

/* ------------------------------------------------------------------------ Bloom filter */

describe('Bloom filter: how many items a false positive really takes', () => {
  /**
   * The false-positive verdict blamed its culprits "between them" and added "no single item set
   * them all". The culprits come from the page's `owner` map, which holds the item that set a bit
   * FIRST, so their number says nothing about how many items were needed: on the page's own
   * default input "cow" reads bits 4 and 7, owned by "egg" and "elm", while "fox" hashes to
   * 4, 7, 19 and had set both of them by itself. The sentence is a claim about coverage, so every
   * case here computes coverage — which items' own positions contain every probed bit — rather
   * than counting owners.
   */
  const firstSetters = (items: string[], k: number, m: number): Map<number, string> => {
    const owner = new Map<number, string>();
    for (const item of items)
      for (const p of bloomPositions(item, k, m)) if (!owner.has(p)) owner.set(p, item);
    return owner;
  };

  const culpritsFor = (items: string[], query: string, k: number, m: number): string[] => {
    const owner = firstSetters(items, k, m);
    return [...new Set(bloomPositions(query, k, m).map((p) => owner.get(p) ?? ''))];
  };

  /** The added items whose own k positions cover every bit the query probes. */
  const soleSetters = (items: string[], query: string, k: number, m: number): string[] => {
    const probed = [...new Set(bloomPositions(query, k, m))];
    return items.filter((item) => {
      const own = new Set(bloomPositions(item, k, m));
      return probed.every((p) => own.has(p));
    });
  };

  const verdict = (said: string[]): string =>
    said.find((m) => m.includes('That is a false positive')) ?? '';

  it('blames one item alone when one item set every bit the query reads', () => {
    const input = { items: 'fox', queries: 'cow', m: 20, k: 3 };
    const culprits = culpritsFor(['fox'], 'cow', 3, 20);
    expect(culprits).toEqual(['fox']);
    const said = messages(bloomFilter.run(input));
    const blame = verdict(said);
    expect(blame).toContain('"fox"');
    expect(blame).not.toMatch(/between them/);
    expect(blame).not.toMatch(/no single item set them all/);
    // The closing summary makes the same claim about the last false positive, so it moves too.
    expect(said[said.length - 1] ?? '').not.toMatch(/no single one of them set them all/);
  });

  it('still shares the blame when the bits really came from different items', () => {
    // "bee" probes bits 1 and 5; "fig" (9, 1, 18), "yam" (12, 13, 9) and "ash" (17, 14, 5) each
    // miss one of the two, so here the shared-blame wording is the true one.
    const items = ['fig', 'yam', 'ash'];
    const input = { items: items.join(', '), queries: 'bee', m: 20, k: 3 };
    const culprits = culpritsFor(items, 'bee', 3, 20);
    expect(culprits.length).toBeGreaterThan(1);
    expect(soleSetters(items, 'bee', 3, 20)).toEqual([]);
    const said = messages(bloomFilter.run(input));
    const blame = verdict(said);
    for (const culprit of culprits) expect(blame).toContain(`"${culprit}"`);
    expect(blame).toMatch(/between them/);
    expect(blame).toMatch(/no single item set them all/);
    expect(said[said.length - 1] ?? '').toMatch(/no single one of them set them all/);
  });

  it('withholds that claim when a later item had covered the bits on its own', () => {
    const items = ['egg', 'owl', 'elm', 'fox', 'ewe'];
    const input = { items: items.join(', '), queries: 'tea, bee, rye, cow', m: 20, k: 3 };
    // Two owners and one coverer: the quantity the old sentence branched on and the quantity it
    // was asserting disagree on the page's own default input.
    const culprits = culpritsFor(items, 'cow', 3, 20);
    expect(culprits.length).toBeGreaterThan(1);
    expect(soleSetters(items, 'cow', 3, 20)).toEqual(['fox']);
    const said = messages(bloomFilter.run(input));
    const blame = verdict(said);
    for (const culprit of culprits) expect(blame).toContain(`"${culprit}"`);
    expect(blame).toContain('"fox"');
    expect(blame).not.toMatch(/no single item set them all/);
    // The closing summary reads the same bits, so it owes the reader the same correction.
    expect(said[said.length - 1] ?? '').toContain('"fox"');
    expect(said[said.length - 1] ?? '').not.toMatch(/no single one of them set them all/);
  });
});
