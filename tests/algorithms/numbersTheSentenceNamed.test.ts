import { describe, expect, it } from 'vitest';
import { kasaiLcp } from '@/algorithms/strings/kasaiLcp';
import { longestRepeatedSubstring } from '@/algorithms/strings/longestRepeated';
import { compressTrie, radixTree } from '@/algorithms/strings/radixTree';
import { rope } from '@/algorithms/strings/rope';
import { suffixArray } from '@/algorithms/strings/suffixArray';
import { generateSuffixInput } from '@/algorithms/strings/textInput';
import { buildTrie } from '@/algorithms/strings/trie';
import { zAlgorithm } from '@/algorithms/strings/zAlgorithm';
import { cleanPattern, generatePatternInput } from '@/algorithms/strings/input';
import { separatorFor } from '@/algorithms/strings/textInput';
import type { Trace } from '@/engine/trace';

/**
 * Six string pages whose sentence named a quantity the run had not produced.
 *
 * `claimsTheRunSupports.test.ts` pins sentences that overstate a run; `lineAnchors.test.ts` pins
 * the line a step points at. Neither can see this class: a sentence whose English is right and
 * whose number is read from the wrong place. A "best so far" read after the variable had already
 * moved to the new best, so it printed 0 on every improvement; a carry note naming the suffix
 * after the last one; a comparison total credited to every round but the one that made a quarter
 * of it; a node count that charged for a concatenation short-circuited away; a space bound in
 * branch points for a structure that holds five nodes and no branch point; and one arm of an
 * if/else covering two different ways a loop can end, one of which reads no character at all and
 * which the page itself refuses to charge a comparison for.
 *
 * The shape every row here keeps: the expected quantity is derived from a second implementation
 * written from the definition, or counted off the trace's own events, never read back off the
 * sentence. Where the defect is which of two quantities a clause names rather than which number
 * is printed, the row measures both quantities, proves they differ on the input it uses, and then
 * asserts the sentence names the right one.
 */

const messages = (trace: Trace): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

/** Suffixes sorted as strings, and neighbouring overlaps measured from scratch. */
function referenceSuffixes(text: string): { sa: number[]; lcp: number[] } {
  const sa = Array.from({ length: text.length }, (_, i) => i).sort((a, b) => {
    const x = text.slice(a);
    const y = text.slice(b);
    return x < y ? -1 : x > y ? 1 : 0;
  });
  const lcp = sa.map((a, r) => {
    const b = sa[r + 1];
    if (b === undefined) return 0;
    let k = 0;
    while (a + k < text.length && b + k < text.length && text[a + k] === text[b + k]) k++;
    return k;
  });
  return { sa, lcp };
}

describe('Longest repeated substring: the overlap it says it beat', () => {
  /**
   * The improvement sentence read `lcp[best]` after `best = r` had run, so it could only ever
   * name this round's own overlap; the ternary guarding that case printed a bare 0 instead. The
   * number it has to name is the largest overlap at any earlier rank, which these two inputs make
   * non-zero at the one rank where the best moves.
   */
  const beaten = (text: string): { rank: number; printed: number }[] =>
    messages(longestRepeatedSubstring.run({ text })).flatMap((m) => {
      const hit = /^Rank (\d+) and rank \d+ share .*That beats the (\d+) before it/.exec(m);
      return hit === null ? [] : [{ rank: Number(hit[1]), printed: Number(hit[2]) }];
    });

  it('names the largest overlap seen at an earlier rank', () => {
    for (const text of ['banana', 'abracadabra', 'mississippi', 'aabaabaab']) {
      const { lcp } = referenceSuffixes(text);
      const rows = beaten(text);
      expect(rows.length, `${text} never reports an improvement`).toBeGreaterThan(0);
      for (const { rank, printed } of rows) {
        const previous = Math.max(...lcp.slice(0, rank));
        expect(printed, `${text}, rank ${String(rank)}`).toBe(previous);
      }
    }
  });

  it('does not print a zero where an earlier rank already overlapped', () => {
    for (const text of ['banana', 'abracadabra']) {
      const { lcp } = referenceSuffixes(text);
      // Non-vacuity: these texts have a positive overlap at rank 0, so there is a real previous
      // best for the sentence to name and `0` cannot be the right answer anywhere.
      expect(lcp[0], `${text} rank 0`).toBeGreaterThan(0);
      for (const { printed } of beaten(text)) expect(printed).toBeGreaterThan(0);
    }
  });
});

describe("Kasai's LCP array: the suffix it says it moves to", () => {
  /**
   * The carry note fires once per measured pair, naming `start + 1`. On the walk's last round
   * `start` is the last position in the text, so `start + 1` is not a suffix at all and no later
   * round reads the carry.
   */
  it('never names a suffix past the end of the text', () => {
    for (const text of ['mississippi', 'banana', 'abracadabra']) {
      const n = text.length;
      const moving = messages(kasaiLcp.run({ text })).flatMap((m) => {
        const hit = /Moving to suffix (\d+)/.exec(m);
        return hit === null ? [] : [Number(hit[1])];
      });
      expect(moving.length, `${text} emits no carry note`).toBeGreaterThan(0);
      for (const index of moving) expect(index, text).toBeLessThan(n);
    }
  });

  it('tells the last round the walk is over, on every text whose last round carries', () => {
    let checked = 0;
    for (let seed = 0; seed < 60; seed++) {
      const input = generateSuffixInput(seed);
      const text = Array.from(input.text).join('');
      const n = text.length;
      if (n < 2) continue;
      const { sa, lcp } = referenceSuffixes(text);
      const rank = Array.from({ length: n }, () => 0);
      for (let r = 0; r < n; r++) rank[sa[r] ?? 0] = r;
      // The walk goes in text order, so the last round is the suffix starting at n - 1. It emits
      // a carry note only when it has a neighbour below it and shares something with it.
      const lastRank = rank[n - 1] ?? 0;
      const lastCarries = lastRank !== n - 1 && (lcp[lastRank] ?? 0) > 0;
      const said = messages(kasaiLcp.run(input));
      const ending = said.filter((m) => m.includes('is the last one in text order'));
      expect(ending.length, text).toBe(lastCarries ? 1 : 0);
      if (lastCarries) {
        checked++;
        expect(ending[0], text).toContain(`Suffix ${String(n - 1)} is the last one`);
        expect(ending[0], text).not.toContain('Moving to suffix');
        expect(ending[0], text).not.toContain('into the next round');
      }
    }
    // Non-vacuity: the arm has to fire somewhere in the sweep, or the assertions above are empty.
    expect(checked).toBeGreaterThan(0);
  });
});

describe('Suffix array: the quantities its closing sentence names', () => {
  /**
   * `rankComparisons` is incremented in both of the page's comparators, so it is the total over
   * every round; the sentence credited it to "every round after" the first. The first round makes
   * a measurable share of it, which is what makes the two quantities different numbers rather
   * than a quibble. The same sentence also reports what round 1 made of the text, and round 1
   * ranks by distinct character, so it produces `new Set(text).size` ranks and not one per
   * character — the count the page itself prints two steps earlier.
   */
  const split = (text: string): { first: number; later: number } => {
    const chars = Array.from(text);
    const n = chars.length;
    const rounds: number[] = [1];
    while ((rounds[rounds.length - 1] ?? 1) < n) rounds.push((rounds[rounds.length - 1] ?? 1) * 2);
    let rank = chars.map((c) => c.codePointAt(0) ?? 0);
    const sa = Array.from({ length: n }, (_, i) => i);
    const key = (i: number, k: number): [number, number] => [
      rank[i] ?? 0,
      i + k < n ? (rank[i + k] ?? 0) : -1,
    ];
    const cmp = (a: readonly [number, number], b: readonly [number, number]): number =>
      a[0] - b[0] || a[1] - b[1];
    let first = 0;
    let later = 0;
    rounds.forEach((k, round) => {
      if (round === 0) {
        const distinct = [...new Set(chars)].sort(
          (a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0),
        );
        const next = chars.map((c) => distinct.indexOf(c));
        sa.sort((a, b) => {
          first++;
          return (next[a] ?? 0) - (next[b] ?? 0) || a - b;
        });
        rank = next;
      } else {
        const shift = k / 2;
        sa.sort((a, b) => {
          later++;
          return cmp(key(a, shift), key(b, shift));
        });
        const next = Array.from({ length: n }, () => 0);
        let r = 0;
        for (let i = 0; i < n; i++) {
          const here = sa[i] ?? 0;
          if (i > 0 && cmp(key(sa[i - 1] ?? 0, shift), key(here, shift)) !== 0) r++;
          next[here] = r;
        }
        rank = next;
      }
    });
    return { first, later };
  };

  it('counts the first round in the total it prints, and says so', () => {
    for (const text of ['banana', 'mississippi']) {
      const { first, later } = split(text);
      // Non-vacuity: the first round really does compare, so the all-rounds total and the
      // after-the-first total are two different numbers on this input.
      expect(first, `${text} first round`).toBeGreaterThan(0);
      const closing = messages(suffixArray.run({ text })).at(-1) ?? '';
      expect(closing, text).toContain(`${String(first + later)} comparisons in all`);
      expect(closing, text).not.toContain(`${String(later)} comparison`);
      expect(closing, text).not.toContain('Every round after it compared pairs of numbers');
    }
  });

  it('does not name one rank per character when the characters repeat', () => {
    for (const text of ['banana', 'mississippi']) {
      const chars = Array.from(text);
      const ranks = new Set(chars).size;
      // Non-vacuity: both texts repeat, so the rank count and the character count are different
      // numbers here and a sentence reading the wrong one shows.
      expect(ranks, text).toBeLessThan(chars.length);
      const said = messages(suffixArray.run({ text }));
      expect(said.find((m) => m.startsWith('Round 1 ranks')) ?? '', text).toContain(
        `means ranks 0 to ${String(ranks - 1)}`,
      );
      expect(said.at(-1) ?? '', text).not.toContain(`${String(chars.length)} ranks`);
    }
  });
});

describe('Radix tree: the unit its space bound is in', () => {
  /**
   * A node survives compression when it ends a word, splits two ways, or is the root, so the node
   * count is bounded by the dictionary, not by the branch points: a dictionary of nested prefixes
   * has no branch point at all and still holds a node per word. The characters are the plain
   * trie's, repacked into the labels.
   */
  const measure = (
    words: string[],
  ): { plain: number; nodes: number; survivors: number; branches: number; labels: number } => {
    const plain = buildTrie(words);
    const radix = compressTrie(plain);
    const survivors = [...radix.values()].filter(
      (nd) => nd.path === '' || nd.isWord || nd.children.size >= 2,
    ).length;
    return {
      plain: plain.size,
      nodes: radix.size,
      survivors,
      branches: [...radix.values()].filter((nd) => nd.children.size >= 2).length,
      labels: [...radix.values()]
        .filter((nd) => nd.path !== '')
        .reduce((sum, nd) => sum + nd.label.length, 0),
    };
  };

  const DICTIONARIES = [
    ['water', 'wave', 'wax'],
    ['car', 'card', 'care', 'cat', 'dog', 'do'],
    ['a', 'ab', 'abc', 'abcd'],
  ];

  it('holds one node per word end, branch point and root, and the plain trie characters', () => {
    for (const words of DICTIONARIES) {
      const { plain, nodes, survivors, labels } = measure(words);
      expect(survivors, words.join(',')).toBe(nodes);
      // Every plain-trie edge belongs to exactly one label, so the compressed tree carries the
      // same characters the trie did.
      expect(labels, words.join(',')).toBe(plain - 1);
    }
  });

  it('is bounded by the word count and not by the branch points', () => {
    const bare = measure(['a', 'ab', 'abc', 'abcd']);
    // No branch point at all, and five nodes: no multiple of the branch-point count bounds this.
    expect(bare.branches).toBe(0);
    expect(bare.nodes).toBe(5);
    for (const words of DICTIONARIES) {
      const { nodes } = measure(words);
      expect(nodes, words.join(',')).toBeGreaterThanOrEqual(words.length);
      expect(nodes, words.join(',')).toBeLessThanOrEqual(2 * words.length);
    }
  });

  it('declares a space bound in the units it actually holds', () => {
    expect(radixTree.complexity.space).toContain('total length of the words');
    expect(radixTree.complexity.space).toContain('number of words');
    expect(radixTree.complexity.space).not.toContain('number of branch points');
  });
});

describe('Rope: the leaf it says was cut and the nodes it says it made', () => {
  /**
   * A cut landing on a leaf boundary splits no leaf and copies nothing, and the page says so —
   * then both summaries went on to report the leaf that was cut and the characters written. The
   * node count was wrong in the same case too: the first unwind step concatenates against a null
   * accumulator, so `concat` returns the other side without making a node, and the count was
   * taken anyway.
   */
  const made = (at: number): { split: number; all: number; said: string[] } => {
    const trace = rope.run({ text: 'stringtrees', at });
    const events = trace.events;
    const from = events.findIndex((e) => e.message?.includes('Now split the rope') === true);
    const to = events.findIndex((e) => e.message?.includes('Two ropes:') === true);
    expect(from, `at ${String(at)}: no split step`).toBeGreaterThanOrEqual(0);
    expect(to, `at ${String(at)}: no summary`).toBeGreaterThan(from);
    const count = (lo: number, hi: number): number =>
      events.slice(lo + 1, hi).filter((e) => e.type === 'createNode').length;
    return { split: count(from, to), all: count(from, events.length), said: messages(trace) };
  };

  const figure = (said: string[], pattern: RegExp): number => {
    for (const m of said) {
      const hit = pattern.exec(m);
      if (hit !== null) return Number(hit[1]);
    }
    throw new Error(`no message matching ${pattern.source}`);
  };

  it('reports no cut leaf and the nodes it really made when the cut falls on a boundary', () => {
    for (const at of [3, 6, 9]) {
      const { split, all, said } = made(at);
      // Non-vacuity: this input reaches the boundary branch rather than passing on an inside cut.
      expect(
        said.some((m) => m.includes('falls exactly on the end of the leaf')),
        `at ${String(at)}`,
      ).toBe(true);
      expect(said.join(' '), `at ${String(at)}`).not.toContain('except the one that was cut');
      expect(said.join(' '), `at ${String(at)}`).not.toContain('the one piece the cut fell inside');
      expect(
        figure(said, /(\d+) nodes? made and not one character moved/),
        `at ${String(at)}`,
      ).toBe(split);
      expect(figure(said, /rearranged (\d+) nodes?\./), `at ${String(at)}`).toBe(all);
    }
  });

  it('still reports the cut leaf, its characters and its nodes when the cut lands inside one', () => {
    for (const at of [4, 5, 7]) {
      const { split, all, said } = made(at);
      const joined = said.join(' ');
      expect(joined, `at ${String(at)}`).toContain('except the one that was cut');
      expect(joined, `at ${String(at)}`).toContain('the one piece the cut fell inside');
      // The characters copied are one whole piece: the leaf the cut landed in.
      const leaf = /The cut lands inside the leaf "([^"]*)"/.exec(joined)?.[1] ?? '';
      expect(leaf.length, `at ${String(at)}`).toBeGreaterThan(0);
      expect(figure(said, /(\d+) characters? copied and \d+ nodes? made/), `at ${String(at)}`).toBe(
        leaf.length,
      );
      expect(figure(said, /\d+ characters? copied and (\d+) nodes? made/), `at ${String(at)}`).toBe(
        split,
      );
      expect(figure(said, /rearranged (\d+) nodes?\./), `at ${String(at)}`).toBe(all);
    }
  });
});

describe('Z-algorithm: which way the comparison loop ended', () => {
  /**
   * The loop at line 6 ends two ways: a character mismatched, or the box already runs to the end
   * of the string and there is no character to read. The page charges a comparison only for the
   * first, and narrated both as the second. The partition is asserted whole — every position, in
   * all three arms — because the new arm sits between the other two and its truth depends on that
   * order.
   */
  type Arm = 'grew' | 'ranOut' | 'mismatch';

  /** The z-algorithm written out again, reporting which exit each position took. */
  function classify(s: string): { z: number[]; arm: Arm[]; mirror: number[] } {
    const n = s.length;
    const z = Array.from({ length: n }, () => 0);
    const arm: Arm[] = Array.from({ length: n }, (): Arm => 'mismatch');
    const mirror = Array.from({ length: n }, () => 0);
    let l = 0;
    let r = 0;
    for (let i = 1; i < n; i++) {
      if (i < r) {
        mirror[i] = z[i - l] ?? 0;
        z[i] = Math.min(r - i, z[i - l] ?? 0);
      }
      let grew = 0;
      while (i + (z[i] ?? 0) < n && s[z[i] ?? 0] === s[i + (z[i] ?? 0)]) {
        grew++;
        z[i] = (z[i] ?? 0) + 1;
      }
      arm[i] = grew > 0 ? 'grew' : i + (z[i] ?? 0) >= n ? 'ranOut' : 'mismatch';
      if (i + (z[i] ?? 0) > r) {
        l = i;
        r = i + (z[i] ?? 0);
      }
    }
    return { z, arm, mirror };
  }

  /** z straight from the definition, so the walk above is not checked against itself. */
  const bruteZ = (s: string): number[] =>
    Array.from({ length: s.length }, (_, i) => {
      if (i === 0) return 0;
      let k = 0;
      while (i + k < s.length && s[k] === s[i + k]) k++;
      return k;
    });

  const armsSaid = (trace: Trace): Map<number, Arm> => {
    const out = new Map<number, Arm>();
    for (const m of messages(trace)) {
      const grew = /so z\[(\d+)\] = \d+\.$/.exec(m);
      if (grew !== null) out.set(Number(grew[1]), 'grew');
      const ranOut = /so z\[(\d+)\] stops at \d+ /.exec(m);
      if (ranOut !== null) out.set(Number(ranOut[1]), 'ranOut');
      const mismatch = /so z\[(\d+)\] stays at \d+\./.exec(m);
      if (mismatch !== null) out.set(Number(mismatch[1]), 'mismatch');
    }
    return out;
  };

  const built = (input: { text: string; pattern: string }): string => {
    const { text, pattern } = cleanPattern(input);
    return [...pattern, separatorFor(text.join(''), pattern.join('')), ...text].join('');
  };

  const CASES = [
    { text: 'xaaa', pattern: 'aa' },
    { text: 'aaaa', pattern: 'aaa' },
    { text: 'zaba', pattern: 'abab' },
    { text: 'aabxaabxcaabxaabxay', pattern: 'aabxaabx' },
  ];

  it('narrates each position with the arm its own loop exit took', () => {
    const seen = { grew: 0, ranOut: 0, mismatch: 0 };
    const inputs = [
      ...CASES,
      ...Array.from({ length: 300 }, (_, seed) => generatePatternInput(seed)),
    ];
    for (const input of inputs) {
      const s = built(input);
      const { z, arm } = classify(s);
      expect(z, s).toEqual(bruteZ(s));
      const said = armsSaid(zAlgorithm.run(input));
      for (let i = 1; i < s.length; i++) {
        seen[arm[i] ?? 'mismatch']++;
        expect(said.get(i), `${s} at ${String(i)}`).toBe(arm[i]);
      }
    }
    // Non-vacuity: all three arms fire across the sweep, so none of the three is asserted empty.
    expect(seen.grew).toBeGreaterThan(0);
    expect(seen.ranOut).toBeGreaterThan(0);
    expect(seen.mismatch).toBeGreaterThan(0);
  });

  it('does not credit the mirror for a value the end of the string settled', () => {
    let narrower = 0;
    for (const input of CASES) {
      const s = built(input);
      const { z, arm, mirror } = classify(s);
      const said = armsSaid(zAlgorithm.run(input));
      const texts = messages(zAlgorithm.run(input));
      for (let i = 1; i < s.length; i++) {
        if (arm[i] !== 'ranOut') continue;
        expect(said.get(i), `${s} at ${String(i)}`).toBe('ranOut');
        const line = texts.find((m) => new RegExp(`z\\[${String(i)}\\] stops at`).test(m)) ?? '';
        expect(line, `${s} at ${String(i)}`).not.toContain('mirror');
        if ((mirror[i] ?? 0) > (z[i] ?? 0)) narrower++;
      }
    }
    // Non-vacuity: somewhere in these cases the box edge, not the mirror, is what fixed the
    // value — 'zaba'/'abab' reaches it at i = 8, where the mirror said 2 and z is 1 — so a
    // sentence crediting the mirror would be false rather than merely loose.
    expect(narrower).toBeGreaterThan(0);
  });
});

/**
 * The split has two cases, and the page's own input range is why.
 *
 * `split` in the listing has three arms — the cut at the start of a leaf, at its end, and inside
 * it — and the page carried narration for all three. The first was unreachable: `cut` is clamped
 * to at least 1, and the descent either leaves `offset` alone or subtracts a weight it is
 * strictly greater than, so `offset` is at least 1 when it arrives at the leaf. A cut on a leaf
 * boundary shows up as `offset === leafText.length` on the leaf before it, which is the second
 * arm. So the dead arm is gone, and this is what keeps it gone honestly: every input the panel
 * allows is swept, and the frame has to say one of the two surviving things.
 */
describe('the rope split, over every input the panel allows', () => {
  // Five characters is where a tree starts: `ropePieces` cuts in threes and folds a leftover
  // single character into the piece before it, so anything shorter is one leaf and the page says
  // so instead of splitting. The short cases are asserted below rather than quietly skipped.
  const texts = ['abcde', 'abcdef', 'stringtrees', 'abcdefghijklmnop'];

  /** The whole range the panel offers, read off the schema rather than assumed. */
  const positions = (): number[] => {
    const field = rope.inputSchema.fields.find((f) => f.key === 'at');
    if (field?.kind !== 'int') throw new Error('rope has no int field for the split position');
    const [lo, hi] = field.range;
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  };

  it('lands on a leaf end or inside a leaf, never anywhere else', () => {
    let boundary = 0;
    let inside = 0;
    for (const text of texts) {
      // Taken from the schema, so if the range is ever widened to include 0 — the one input the
      // deleted arm existed for — this sweep reaches it and fails on the frame that is missing.
      for (const at of positions()) {
        const trace = rope.run({ text, at });
        const said = messages(trace).filter(
          (m) => m.includes('falls exactly on') || m.includes('The cut lands inside the leaf'),
        );
        expect(said, `${text} at ${String(at)} says what the cut hit, once`).toHaveLength(1);
        const only = said[0] ?? '';
        if (only.includes('falls exactly on')) {
          // The surviving boundary arm, and it must be the end of a leaf: the start-of-leaf
          // wording is what was deleted, so seeing it again means the clamp has moved.
          expect(only, `${text} at ${String(at)}`).toMatch(/exactly on the end of the leaf/);
          boundary++;
        } else {
          // Not just which arm spoke: the figure it quotes. A cut at the start of a leaf would
          // reach this arm too and read "0 characters in", which is the falsehood the deleted
          // arm existed to avoid — so the offset has to be strictly inside the leaf it names.
          const parts = /inside the leaf "([^"]*)", (\d+) characters? in/.exec(only);
          expect(parts, `${text} at ${String(at)} names the leaf and how far in`).not.toBeNull();
          const leaf = parts?.[1] ?? '';
          const into = Number(parts?.[2]);
          expect(into, `${text} at ${String(at)} is past the leaf's start`).toBeGreaterThan(0);
          expect(into, `${text} at ${String(at)} is before the leaf's end`).toBeLessThan(
            leaf.length,
          );
          inside++;
        }
      }
    }
    // Both arms reached, so neither assertion above is passing for want of a case.
    expect(boundary, 'some cut falls on a leaf boundary').toBeGreaterThan(0);
    expect(inside, 'some cut falls inside a leaf').toBeGreaterThan(0);
  });

  it('says so instead, on a text too short to have a tree', () => {
    for (const text of ['ab', 'abc', 'rope']) {
      const said = messages(rope.run({ text, at: 1 }));
      expect(said, `${text} explains itself in one frame`).toHaveLength(1);
      expect(said[0], text).toMatch(/fits in one leaf/);
    }
  });
});
