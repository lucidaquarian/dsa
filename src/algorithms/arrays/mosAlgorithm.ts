import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import {
  blockSize,
  generateMoInput,
  mosSchema,
  parseQueries,
  type MoInput,
  type Query,
} from './blockInput';

const source = `function mo(a: number[], queries: Query[]): number[] {
  const b = Math.ceil(Math.sqrt(a.length));
  const order = queries.map((_, i) => i);
  order.sort((x, y) => {
    const bx = Math.floor(queries[x].from / b);
    const by = Math.floor(queries[y].from / b);
    return bx - by || queries[x].to - queries[y].to;   // block first, then right end
  });
  const answer: number[] = [];
  let l = 0, r = -1;                                   // the window starts empty
  for (const q of order) {
    while (r < queries[q].to) add(a[++r]);
    while (l > queries[q].from) add(a[--l]);
    while (r > queries[q].to) remove(a[r--]);
    while (l < queries[q].from) remove(a[l++]);
    answer[q] = distinct;                              // stored where it was asked
  }
  return answer;
}
`;

export const mosAlgorithm = defineAlgorithm({
  id: 'mos-algorithm',
  name: "Mo's algorithm",
  category: 'array',
  structure: 'array',
  complexity: {
    time: { best: 'O((n + q)√n)', average: 'O((n + q)√n)', worst: 'O((n + q)√n)' },
    space: 'O(n + q)',
  },
  tags: ['offline', 'range query', 'blocks', 'two pointers'],
  source: { ts: source },
  inputSchema: mosSchema,
  generateInput: (seed) => generateMoInput(seed),
  run(input: MoInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    if (n === 0) {
      t.line(2).say('There are no values, so there is nothing to ask about.').note('empty');
      return t.finish();
    }
    const parsed = parseQueries(input.queries, n);
    const queries: Query[] = parsed.length > 0 ? parsed : [{ from: 0, to: n - 1 }];

    const b = blockSize(n);
    const blockOf = (i: number) => Math.floor(i / b);
    const label = (q: Query) => `${q.from}–${q.to}`;
    /** A pointer one past either end is not an index the array can hold, so it is dropped. */
    const mark = (i: number) => (i >= 0 && i < n ? i : null);
    const cells = (from: number, to: number) =>
      to < from ? [] : Array.from({ length: to - from + 1 }, (_, k) => from + k);

    const naive = queries.reduce((sum, q) => sum + (q.to - q.from + 1), 0);
    const order = queries
      .map((_, i) => i)
      .sort((x, y) => {
        const qx = queries[x] ?? { from: 0, to: 0 };
        const qy = queries[y] ?? { from: 0, to: 0 };
        return blockOf(qx.from) - blockOf(qy.from) || qx.to - qy.to;
      });

    // The frequency table is the "answer" the window carries; distinct is what is asked for.
    const freq = new Map<number, number>();
    let distinct = 0;
    const gain = (i: number): void => {
      const v = t.get(i);
      const seen = freq.get(v) ?? 0;
      freq.set(v, seen + 1);
      if (seen === 0) distinct++;
    };
    const lose = (i: number): void => {
      const v = t.get(i);
      const seen = freq.get(v) ?? 0;
      freq.set(v, seen - 1);
      if (seen === 1) distinct--;
    };

    const answers = queries.map((q) => `${label(q)}: ?`);
    let curL = 0;
    let curR = -1;
    let moves = 0;

    t.line(2)
      .say(
        `${plural(queries.length, 'question')} about ranges of this array, and each one asks how many different values its range holds. That cannot be answered by subtracting prefix sums — distinctness is not additive — so answering each one alone means scanning it, ${plural(naive, 'value')} of reading in total. Mo's algorithm refuses to answer them in the order they were asked.`,
      )
      .auxiliary('answers', 'array', [...answers]);
    t.line(4)
      .say(
        `Instead the questions are sorted: first by which block of ${b} their left end falls in, then by their right end. Nothing about the answers changes — only the order the window visits them in. Taking them in the order ${order.map((i) => label(queries[i] ?? { from: 0, to: 0 })).join(', ')}.`,
      )
      .auxiliary('cost', 'map', {
        'pointer moves': 0,
        'a scan each would read': naive,
        'block width': b,
      });
    t.line(10)
      .say(
        `Two pointers hold the current window, and they start with it empty. Every step from here moves one of them by one place, adding or dropping a single value — the running count of distinct values is repaired in constant time each time.`,
      )
      .pointer('L', mark(curL));
    t.pointer('R', mark(curR));

    // The run's phases are the blocks, not the queries: `order` visits the queries grouped by
    // the block their left end falls in, so the label is emitted when that block changes and
    // names a group rather than a question. Once per query it would make the tick count the
    // number of questions the reader typed — nine queries would overflow the axis and six
    // queries all starting in block 0 would leave it plain, neither of which says anything
    // about Mo's algorithm. A run whose queries all start in one block is left plain for the
    // same reason: there is no grouping to show.
    let lastBlock = -1;

    for (const qi of order) {
      const q = queries[qi] ?? { from: 0, to: 0 };
      const block = blockOf(q.from);
      t.line(11).say(
        `Query #${qi}, [${q.from}, ${q.to}]. The window is ${curR < curL ? 'empty' : `[${curL}, ${curR}]`}, so the pointers walk from there to here rather than starting over.`,
      );
      if (block !== lastBlock) {
        t.phase(`block ${String(block)}`);
        lastBlock = block;
      }
      t.highlight(cells(q.from, q.to), 'compare');

      let ran = false;
      while (curR < q.to) {
        curR++;
        gain(curR);
        moves++;
        t.line(12)
          .say(
            `R steps right onto index ${curR} and takes ${t.get(curR)} into the window, which now holds ${plural(distinct, 'distinct value')}.`,
          )
          .highlight(cells(curL, curR), 'active');
        ran = true;
      }
      if (ran) t.pointer('R', mark(curR));

      ran = false;
      while (curL > q.from) {
        curL--;
        gain(curL);
        moves++;
        t.line(13)
          .say(
            `L steps left onto index ${curL}, pulling ${t.get(curL)} back in: ${plural(distinct, 'distinct value')}.`,
          )
          .highlight(cells(curL, curR), 'active');
        ran = true;
      }
      if (ran) t.pointer('L', mark(curL));

      ran = false;
      while (curR > q.to) {
        lose(curR);
        curR--;
        moves++;
        t.line(14)
          .say(
            `R steps back left, dropping index ${curR + 1}: ${plural(distinct, 'distinct value')} left in the window.`,
          )
          .highlight(cells(curL, curR), 'active');
        ran = true;
      }
      if (ran) t.pointer('R', mark(curR));

      ran = false;
      while (curL < q.from) {
        lose(curL);
        curL++;
        moves++;
        t.line(15)
          .say(
            `L steps right, dropping index ${curL - 1}: ${plural(distinct, 'distinct value')} left.`,
          )
          .highlight(cells(curL, curR), 'active');
        ran = true;
      }
      if (ran) t.pointer('L', mark(curL));

      answers[qi] = `${label(q)}: ${distinct}`;
      t.line(16)
        .say(
          `The window is now exactly [${q.from}, ${q.to}], so the running count is the answer to query #${qi}: ${plural(distinct, 'distinct value')}. It is written back into slot ${qi}, where it was asked, not where it was answered — the sorted order was only ever a route.`,
        )
        .auxiliary('answers', 'array', [...answers]);
      t.auxiliary('cost', 'map', {
        'pointer moves': moves,
        'a scan each would read': naive,
        'block width': b,
      });
    }

    t.line(18)
      .say(
        `All ${plural(queries.length, 'query', 'queries')} answered, in the order they were asked, after ${plural(moves, 'pointer move')} in total against the ${naive} values a scan per query would have read. The saving comes from the sort: inside one block the right pointer only ever moves forward, so it crosses the array once per block rather than once per query, and the left pointer never wanders more than a block's width. That is ${plural(b, 'step')} per query plus one sweep per block — O((n + q)√n) all together. The catch is that every question had to be known in advance.`,
      )
      .highlight([], 'compare');
    return t.finish();
  },
});
