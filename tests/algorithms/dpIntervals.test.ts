import { describe, expect, it } from 'vitest';
import { eggDrop } from '@/algorithms/dp/eggDrop';
import { matrixChain } from '@/algorithms/dp/matrixChain';
import { palindromePartition } from '@/algorithms/dp/palindromePartition';
import { wordBreak } from '@/algorithms/dp/wordBreak';
import {
  chainCosts,
  chainDims,
  DICTIONARY,
  eggShape,
  generateChain,
  generateEgg,
  generatePartition,
  generateWordBreak,
  referenceBreakable,
  referenceCuts,
  referenceDrops,
  textOf,
  wordsOf,
} from '@/algorithms/dp/intervalInput';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastGrid = (trace: Trace<'grid'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastArray = (trace: Trace<'array'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const result = (state: {
  auxiliary: Record<string, { state: unknown }>;
}): Record<string, unknown> => (state.auxiliary.result?.state ?? {}) as Record<string, unknown>;

describe('Matrix chain multiplication', () => {
  it('finds the cheapest bracketing a brute force over every split finds', () => {
    // chainCosts recurses over every parenthesisation from the definition; the page fills a
    // table by increasing span. Neither is derived from the other.
    for (let seed = 0; seed < 8; seed++) {
      const input = generateChain(seed);
      const want = chainCosts(chainDims(input));
      const got = result(lastGrid(matrixChain.run(input)));
      expect(got.cheapest, `seed ${String(seed)}`).toBe(want.best);
      expect(got.dearest, `seed ${String(seed)}`).toBe(want.worst);
    }
  });

  it('costs 4500 on the textbook chain, and 27000 the other way round', () => {
    // Stated from the arithmetic rather than read back out of the page: 10x30, 30x5, 5x60 costs
    // 10*30*5 + 10*5*60 = 1500 + 3000 = 4500 bracketed left-first, and 30*5*60 + 10*30*60 =
    // 9000 + 18000 = 27000 bracketed right-first.
    const got = result(lastGrid(matrixChain.run({ dims: [10, 30, 5, 60] })));
    expect(got.cheapest).toBe(4500);
    expect(got.dearest).toBe(27_000);
    expect(got.order).toBe('((M1M2)M3)');
  });

  it('reports a bracketing that actually costs what it claims', () => {
    // The cost can be right while the recorded split is wrong: the table's minimum comes out of
    // the same arithmetic either way, and only the reconstruction notices. So the reported
    // bracketing is parsed and re-costed here from the dimensions alone.
    const cost = (order: string, dims: readonly number[]): number => {
      // A bracketing is a binary tree over the matrices; walk it and add up the joins. Each node
      // returns the rows and columns of the product it stands for, plus what it cost to get there.
      let at = 0;
      const walk = (): { rows: number; cols: number; cost: number } => {
        if (order[at] === '(') {
          at++;
          const left = walk();
          const right = walk();
          at++; // past ')'
          return {
            rows: left.rows,
            cols: right.cols,
            cost: left.cost + right.cost + left.rows * left.cols * right.cols,
          };
        }
        at++; // past 'M'
        let digits = '';
        while (/[0-9]/.test(order[at] ?? '')) digits += order[at++] ?? '';
        const k = Number(digits) - 1;
        return { rows: dims[k] ?? 0, cols: dims[k + 1] ?? 0, cost: 0 };
      };
      return walk().cost;
    };
    for (let seed = 0; seed < 8; seed++) {
      const input = generateChain(seed);
      const dims = chainDims(input);
      const got = result(lastGrid(matrixChain.run(input)));
      expect(cost(String(got.order), dims), `seed ${String(seed)}`).toBe(got.cheapest);
    }
    expect(cost('((M1M2)M3)', [10, 30, 5, 60])).toBe(4500);
    expect(cost('(M1(M2M3))', [10, 30, 5, 60])).toBe(27_000);
  });

  it('fills only the upper triangle, one cell per span', () => {
    // n(n+1)/2 spans, and nothing below the diagonal: the lower half is not a shorter answer,
    // it is a span that does not exist.
    const input = { dims: [5, 4, 6, 2, 7] };
    const n = chainDims(input).length - 1;
    const grid = lastGrid(matrixChain.run(input));
    let filled = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const cell = grid.cells[i]?.[j];
        if (j >= i) {
          expect(cell, `[${String(i)}][${String(j)}]`).not.toBeNull();
          filled++;
        } else expect(cell, `[${String(i)}][${String(j)}]`).toBeNull();
      }
    expect(filled).toBe((n * (n + 1)) / 2);
  });

  it('never generates a chain where the bracketing does not matter', () => {
    // A chain whose every parenthesisation costs the same is a table nobody needed.
    for (let seed = 0; seed < 8; seed++) {
      const { best, worst } = chainCosts(chainDims(generateChain(seed)));
      expect(worst / best, `seed ${String(seed)}`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Egg drop', () => {
  it('needs as many drops as a brute force over every first floor says', () => {
    for (let eggs = 1; eggs <= 4; eggs++)
      for (let floors = 2; floors <= 12; floors++) {
        const got = result(lastGrid(eggDrop.run({ eggs, floors })));
        expect(got.drops, `${String(eggs)} eggs, ${String(floors)} floors`).toBe(
          referenceDrops(eggs, floors),
        );
      }
  });

  it('hits the numbers the problem is famous for', () => {
    // Stated independently: two eggs and a hundred floors is the classic, and its answer is 14
    // because 14 + 13 + ... + 1 = 105 >= 100. At the sizes this page draws, two eggs and ten
    // floors is 4, because 4 + 3 + 2 + 1 = 10.
    expect(referenceDrops(2, 10)).toBe(4);
    expect(referenceDrops(2, 100)).toBe(14);
    // One egg has no choice but to walk.
    for (let k = 2; k <= 12; k++) expect(referenceDrops(1, k)).toBe(k);
    // Enough eggs and it becomes binary search: ceil(log2(k + 1)).
    for (let k = 2; k <= 12; k++) expect(referenceDrops(k, k)).toBe(Math.ceil(Math.log2(k + 1)));
  });

  it('beats the one-egg walk whenever there is a second egg', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateEgg(seed);
      const { floors } = eggShape(input);
      const got = result(lastGrid(eggDrop.run(input)));
      expect(got['with one egg'], `seed ${String(seed)}`).toBe(floors);
      expect(Number(got.drops), `seed ${String(seed)}`).toBeLessThan(floors);
    }
  });
});

describe('Word break', () => {
  it('agrees with a brute force over every cut position', () => {
    const texts = ['catsanddog', 'catsandog', 'sandcatdog', 'dogsandcat', 'aaa', 'catcat'];
    for (const text of texts) {
      const input = { text, words: DICTIONARY.join(',') };
      const got = result(lastArray(wordBreak.run(input)));
      expect(got.breakable, text).toBe(
        referenceBreakable(textOf(input), wordsOf(input)) ? 'yes' : 'no',
      );
    }
  });

  it('reports pieces that really are dictionary words and really spell the text', () => {
    // A page can report the right yes/no and still name the wrong pieces.
    for (let seed = 0; seed < 8; seed++) {
      const input = generateWordBreak(seed);
      const got = result(lastArray(wordBreak.run(input)));
      if (got.breakable !== 'yes') continue;
      const pieces = String(got.pieces).split(' ');
      const dict = new Set(wordsOf(input));
      for (const piece of pieces) expect(dict.has(piece), `${piece} is a word`).toBe(true);
      expect(pieces.join('')).toBe(textOf(input));
    }
  });

  it('ends with the probe cleared and the answer in a colour of its own', () => {
    // The last window tried was left on screen in a third colour, competing with the answer, and
    // the answer itself was drawn in `found` over `sorted` — two greens on the same cells, which
    // read as one. The closing frame is now: green for every cuttable length, amber for the last
    // character of each chosen piece, nothing else.
    const last = lastArray(wordBreak.run({ text: 'dogsandcat', words: DICTIONARY.join(',') }));
    const group = (style: string): number[] =>
      last.highlights.find((h) => h.style === style)?.indices ?? [];
    expect(group('compare'), 'the probe is cleared').toEqual([]);
    expect(group('muted'), 'the rejected window is cleared').toEqual([]);
    expect(group('found'), 'no second green').toEqual([]);
    // dog | sand | cat ends at 2, 6 and 9.
    expect(group('active')).toEqual([2, 6, 9]);
    expect(group('sorted').length, 'every cuttable length stays marked').toBeGreaterThan(3);
  });

  it('reaches both outcomes across the generated seeds', () => {
    // A page that only ever succeeds never shows the row of falses that is half the lesson.
    const outcomes = new Set(
      Array.from({ length: 8 }, (_, seed) =>
        String(result(lastArray(wordBreak.run(generateWordBreak(seed)))).breakable),
      ),
    );
    expect([...outcomes].sort()).toEqual(['no', 'yes']);
  });
});

describe('Palindrome partitioning', () => {
  it('needs as many cuts as a plain scan over every split says', () => {
    const texts = ['aabxbaa', 'banana', 'abacdc', 'racecarx', 'abcde', 'aaaa', 'a'];
    for (const text of texts) {
      const got = result(lastGrid(palindromePartition.run({ text })));
      expect(got.cuts, text).toBe(referenceCuts(text));
    }
  });

  it('reports pieces that are palindromes and spell the text back', () => {
    // The count can be right while the pieces are wrong, and the pieces are what is drawn.
    for (let seed = 0; seed < 8; seed++) {
      const input = generatePartition(seed);
      const text = textOf(input);
      const got = result(lastGrid(palindromePartition.run(input)));
      const pieces = String(got.pieces).split(' ');
      expect(pieces.join(''), `seed ${String(seed)}`).toBe(text);
      expect(pieces.length, `seed ${String(seed)}`).toBe(Number(got.cuts) + 1);
      for (const piece of pieces)
        expect(Array.from(piece).reverse().join(''), `${piece} reads both ways`).toBe(piece);
    }
  });

  it('marks a cell true exactly when the slice reads the same both ways', () => {
    // Checked over the whole table, not only the slices the answer happens to use.
    const text = 'aabxbaa';
    const grid = lastGrid(palindromePartition.run({ text }));
    for (let i = 0; i < text.length; i++)
      for (let j = i; j < text.length; j++) {
        const slice = text.slice(i, j + 1);
        const want = slice === Array.from(slice).reverse().join('');
        expect(grid.cells[i]?.[j], slice).toBe(want ? 'yes' : '·');
      }
  });

  it('never generates a string with no palindrome worth finding', () => {
    // All-distinct letters need a cut between every pair and show nothing about the table.
    for (let seed = 0; seed < 8; seed++) {
      const text = textOf(generatePartition(seed));
      expect(referenceCuts(text), `seed ${String(seed)}`).toBeLessThan(text.length - 1);
    }
  });
});

describe('lines, determinism and narration', () => {
  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const chain = generateChain(seed);
      expect(JSON.stringify(matrixChain.run(chain).events)).toBe(
        JSON.stringify(matrixChain.run(chain).events),
      );
      expectValidLineReferences(matrixChain, matrixChain.run(chain));

      const egg = generateEgg(seed);
      expect(JSON.stringify(eggDrop.run(egg).events)).toBe(JSON.stringify(eggDrop.run(egg).events));
      expectValidLineReferences(eggDrop, eggDrop.run(egg));

      const wb = generateWordBreak(seed);
      expect(JSON.stringify(wordBreak.run(wb).events)).toBe(
        JSON.stringify(wordBreak.run(wb).events),
      );
      expectValidLineReferences(wordBreak, wordBreak.run(wb));

      const pp = generatePartition(seed);
      expect(JSON.stringify(palindromePartition.run(pp).events)).toBe(
        JSON.stringify(palindromePartition.run(pp).events),
      );
      expectValidLineReferences(palindromePartition, palindromePartition.run(pp));
    }
    // Degenerate shapes, which are where a line reference usually goes wrong.
    expectValidLineReferences(matrixChain, matrixChain.run({ dims: [3, 4, 5] }));
    expectValidLineReferences(eggDrop, eggDrop.run({ eggs: 1, floors: 2 }));
    expectValidLineReferences(wordBreak, wordBreak.run({ text: 'zzz', words: 'a,b' }));
    expectValidLineReferences(palindromePartition, palindromePartition.run({ text: 'ab' }));
  });
});
