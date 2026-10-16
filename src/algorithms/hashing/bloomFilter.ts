import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { parseWords } from './input';

const source = `class BloomFilter {
  bits: number[];
  constructor(m: number, readonly k: number) {
    this.bits = new Array(m).fill(0);
  }
  hash(item: string, i: number): number {
    let h = (2166136261 ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
    for (const ch of item) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return ((h ^ (h >>> 15)) >>> 0) % this.bits.length;
  }
  add(item: string): void {
    for (let i = 0; i < this.k; i++) {
      this.bits[this.hash(item, i)] = 1;        // a bit is never cleared again
    }
  }
  mayContain(item: string): boolean {
    for (let i = 0; i < this.k; i++) {
      if (this.bits[this.hash(item, i)] === 0) return false;   // definitely absent
    }
    return true;                                // added, or k bits set by others
  }
}
`;

const L = { init: 4, hashLoop: 8, hashOut: 9, addLoop: 12, addSet: 13, ask: 17, zero: 18, all: 20 };

export interface BloomInput {
  items: string;
  queries: string;
  m: number;
  k: number;
}

/** The i-th hash of an item: FNV-1a salted by `i`, folded into `0 .. m - 1`. */
export function bloomHash(item: string, i: number, m: number): number {
  let h = (2166136261 ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  for (const ch of item) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) % m;
}

/** The k positions an item touches, in hash order (repeats kept: k hashes can collide). */
export function bloomPositions(item: string, k: number, m: number): number[] {
  return Array.from({ length: k }, (_, i) => bloomHash(item, i, m));
}

const clampM = (m: number): number => Math.max(8, Math.min(32, Math.floor(m)));
const clampK = (k: number): number => Math.max(1, Math.min(4, Math.floor(k)));

/** Short words keep a bit label to four characters, which is all a slot has room for. */
const WORDS = [
  'fig',
  'yam',
  'elm',
  'oak',
  'ash',
  'rye',
  'oat',
  'pea',
  'nut',
  'cod',
  'ham',
  'jam',
  'egg',
  'tea',
  'owl',
  'ant',
  'bee',
  'cat',
  'dog',
  'fox',
  'hen',
  'pig',
  'ewe',
  'cow',
];

/** Which items are false positives against a filter holding `items`, in the given order. */
export function falsePositives(items: string[], candidates: string[], k: number, m: number) {
  const bits = new Array<boolean>(m).fill(false);
  for (const item of items) for (const p of bloomPositions(item, k, m)) bits[p] = true;
  return candidates.filter(
    (c) => !items.includes(c) && bloomPositions(c, k, m).every((p) => bits[p]),
  );
}

const DEFAULT_ITEMS = 'egg, owl, elm, fox, ewe';
const DEFAULT_QUERIES = 'tea, bee, rye, cow';

/**
 * A word set and a query list where at least one query is a false positive and at least one is
 * a definite miss. A run without both shows neither half of what the structure is for, so the
 * generator searches instead of hoping.
 */
export function generateBloomInput(seed: number): BloomInput {
  const rng = createRng(seed);
  const m = 20;
  const k = 3;
  for (let attempt = 0; attempt < 60; attempt++) {
    const order = rng.shuffle(WORDS);
    const items = order.slice(0, 5);
    const rest = order.slice(5);
    const fps = falsePositives(items, rest, k, m);
    const misses = rest.filter((w) => !fps.includes(w));
    const fp = fps[0];
    if (fp === undefined || misses.length < 3) continue;
    // The two clean misses come first so the false positive lands as the surprise it is.
    const queries = [...misses.slice(0, 3), fp];
    return { items: items.join(', '), queries: queries.join(', '), m, k };
  }
  return { items: DEFAULT_ITEMS, queries: DEFAULT_QUERIES, m, k };
}

export const bloomFilter = defineAlgorithm({
  id: 'bloom-filter',
  name: 'Bloom filter',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(k)', average: 'O(k)', worst: 'O(k)' }, space: 'O(m) bits' },
  tags: ['probabilistic', 'membership', 'bit-array', 'false-positives', 'no-false-negatives'],
  source: { ts: source },
  inputSchema: {
    fields: [
      { kind: 'string', key: 'items', label: 'Items added', maxLength: 80, default: DEFAULT_ITEMS },
      {
        kind: 'string',
        key: 'queries',
        label: 'Items asked about afterwards',
        maxLength: 80,
        default: DEFAULT_QUERIES,
      },
      { kind: 'int', key: 'm', label: 'Bits m', range: [8, 32], default: 20 },
      { kind: 'int', key: 'k', label: 'Hash functions k', range: [1, 4], default: 3 },
    ],
  },
  generateInput: (seed) => generateBloomInput(seed),
  run(input: BloomInput) {
    const m = clampM(input.m);
    const k = clampK(input.k);
    const items = parseWords(input.items).slice(0, 8);
    const queries = parseWords(input.queries).slice(0, 8);
    const t = HashTracer.empty(m, 'open');
    // Which item first set each bit, so a false positive can name the culprits.
    const owner = new Map<number, string>();
    const label = new Map<number, string>();

    const stats = () => ({
      bits: `${t.size}/${m}`,
      items: items.length,
      k,
      rate: `${Math.round(Math.pow(t.size / m, k) * 100)}%`,
    });

    t.line(L.init)
      .say(
        `A Bloom filter is ${plural(m, 'bit')}, all zero, and ${plural(k, 'hash function')}. It ` +
          'stores no keys at all: adding an item only turns on the bits its hashes point at.',
      )
      .auxiliary('filter', 'map', stats());

    // A run of this page is three phases — fill the filter, ask it about the items that went in,
    // then ask it the queries — and the ticks under the scrubber name all three. This one carries
    // no sentence of its own: the opening above is still the one on screen, and it is the right
    // one, because adding is what the tick announces.
    if (items.length > 0) t.line(L.addLoop).phase('adding');

    for (const item of items) {
      const positions = bloomPositions(item, k, m);
      t.line(L.addLoop)
        .say(
          `add("${item}"): hash it ${k} times. The arrows are h0..h${k - 1}, landing on ` +
            `${positions.join(', ')}.`,
        )
        .probe(positions);
      positions.forEach((slot, i) => {
        const held = owner.get(slot);
        if (held === undefined) {
          const key = `${item}${i + 1}`;
          owner.set(slot, item);
          label.set(slot, key);
          t.line(L.addSet)
            .say(`h${i}("${item}") = ${slot}: that bit was 0, so it becomes 1.`)
            .insert(slot, key, null);
        } else {
          t.line(L.addSet)
            .say(
              `h${i}("${item}") = ${slot}: already 1, set by "${held}". Nothing changes — and ` +
                'nothing records that two items share this bit.',
            )
            .probe([slot]);
        }
      });
      t.auxiliary('filter', 'map', stats());
    }

    /**
     * The added item whose own positions cover every one of `bits`, if any item does. `owner`
     * holds only the first item to reach a bit, so a filter can hold an item that set all of a
     * stranger's bits by itself and still show a different owner for each of them.
     */
    const soleSetter = (bits: number[]): string | undefined =>
      items.find((candidate) => {
        const own = new Set(bloomPositions(candidate, k, m));
        return bits.every((p) => own.has(p));
      });

    /** One query: the k arrows, then the verdict. Returns true when the filter says "maybe". */
    const ask = (item: string, expectMember: boolean): boolean => {
      const positions = bloomPositions(item, k, m);
      t.clear();
      t.line(L.ask)
        .say(
          `mayContain("${item}"): read the same ${plural(k, 'position')}, ${positions.join(', ')}.`,
        )
        .probe(positions);
      const zero = positions.find((p) => owner.get(p) === undefined);
      if (zero !== undefined) {
        t.line(L.zero)
          .say(
            `Bit ${zero} is 0. One zero is enough: no item that was added could have left it ` +
              `zero, so "${item}" is definitely not in the set.`,
          )
          .highlightSlot([zero], 'active');
        return false;
      }
      const distinct = [...new Set(positions)];
      const culprits = [...new Set(positions.map((p) => owner.get(p) ?? item))];
      if (expectMember) {
        t.line(L.all)
          .say(
            `Every one of those bits is 1, so the answer is "possibly present" — and "${item}" ` +
              'really was added. A member can never answer anything else: its bits were set when ' +
              'it went in, and no bit is ever cleared.',
          )
          .highlightSlot(positions, 'found');
        return true;
      }
      const sole = soleSetter(distinct);
      t.line(L.all)
        .say(
          `All ${plural(k, 'bit')} are 1, so the filter answers "possibly present" — but ` +
            `"${item}" was never added. ${plural(distinct.length, 'bit')} to check, ` +
            `${distinct.join(', ')}, and ` +
            (culprits.length === 1
              ? `"${culprits[0] ?? ''}" alone had already set every one of them. `
              : `${culprits.map((c) => `"${c}"`).join(', ')} had set every one of them between ` +
                'them. ') +
            // Several owners do not mean several items were needed, so only `sole` may decide
            // whether to say no single item set them all: a bit remembers the first setter alone.
            (sole === undefined
              ? 'That is a false positive: no single item set them all.'
              : culprits.length === 1
                ? 'That is a false positive: the filter stores bits, not which item set them.'
                : `That is a false positive — and "${sole}" had set every one of them on its ` +
                  'own as well: the filter stores bits, not which item set them.'),
        )
        .highlightSlot(positions, 'error');
      t.highlightEntry(
        positions.map((p) => label.get(p) ?? ''),
        'visited',
      );
      return true;
    };

    if (items.length > 0) {
      t.clear();
      t.line(L.ask)
        .say(
          'First the guarantee: ask the filter about every item that was added. All of them must ' +
            'come back "possibly present", because a Bloom filter has no false negatives.',
        )
        // 'sweep' before: both halves of the page are sweeps, and this one is the members.
        .phase('members');
    }
    for (const item of items) ask(item, true);

    // The third phase needs a sentence of its own: the one left on screen is the conclusion of
    // the members sweep, about a word that *was* added, and this tick announces the opposite.
    if (queries.length > 0) {
      t.line(L.ask)
        .say(
          'Now the queries. One of them that was never added can still answer "possibly ' +
            'present", because other items may have set every bit it checks — the false ' +
            'positive the filter trades for storing no keys at all.',
        )
        .phase('queries');
    }
    const wrong: string[] = [];
    for (const q of queries) {
      const member = items.includes(q);
      const maybe = ask(q, member);
      if (maybe && !member) wrong.push(q);
    }

    const fpBits = wrong.length === 0 ? [] : bloomPositions(wrong[wrong.length - 1] ?? '', k, m);
    const fpCulprits = [...new Set(fpBits.map((p) => owner.get(p) ?? ''))];
    const fpSole = wrong.length === 0 ? undefined : soleSetter([...new Set(fpBits)]);
    t.clear();
    t.auxiliary('filter', 'map', stats());
    t.line(L.all)
      .say(
        `${plural(t.size, 'bit')} of ${m} are set after ${plural(items.length, 'item')}, so a ` +
          `word nobody added still passes all ${plural(k, 'test')} about ` +
          `${Math.round(Math.pow(t.size / m, k) * 100)}% of the time. ` +
          (wrong.length === 0
            ? 'None of the queries hit that today.'
            : `${wrong.map((w) => `"${w}"`).join(', ')} did. The items marked purple are the ones ` +
              'that had already set every bit it checks' +
              (fpCulprits.length === 1
                ? `, and they are all "${fpCulprits[0] ?? ''}": one item had set them all on ` +
                  'its own. '
                : fpSole === undefined
                  ? ' — no single one of them set them all. '
                  : ` — and "${fpSole}" had set every one of them on its own as well: purple ` +
                    'marks the first item to reach a bit, not the only one that set it. ') +
              'More bits or fewer items push the rate down; nothing removes it.'),
      )
      .highlightSlot(fpBits, 'error');
    t.highlightEntry(
      fpBits.map((p) => label.get(p) ?? ''),
      'visited',
    );
    return t.finish();
  },
});
