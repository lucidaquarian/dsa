import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { applyLinkedEvent, createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, LinkedSnapshot, NodeValue, Panel, PanelEvent } from '@/engine/trace';

const source = `function search(list: SkipList, target: number): Node | null {
  let node = list.head;
  for (let level = list.height - 1; level >= 0; level--) {
    while (node.next[level] !== null && node.next[level].key <= target) {
      node = node.next[level];                 // still short of the target: move right
    }
  }
  return node.key === target ? node : null;    // level 0 holds every key
}
function insert(list: SkipList, key: number): void {
  let height = 1;
  while (coinFlip() && height < list.maxHeight) height++;
  spliceIn(list, key, height);
}
function searchFlat(list: SkipList, target: number): Node | null {
  let node = list.head.next[0];
  while (node !== null && node.key < target) node = node.next[0];
  return node !== null && node.key === target ? node : null;
}
`;

const L = {
  search: 1,
  start: 2,
  level: 3,
  look: 4,
  right: 5,
  ret: 8,
  insert: 10,
  height: 11,
  flip: 12,
  splice: 13,
  flat: 15,
  flatStart: 16,
  flatWalk: 17,
  flatRet: 18,
};

const HEAD: NodeValue = '−∞';
/** Drawn where a tower does not reach, so every level lines up column for column with the one below. */
const GAP: NodeValue = '·';
const MAX_HEIGHT = 4;

export interface SkipListInput {
  keys: number[];
  heights: number[];
  target: number;
}

const panelName = (level: number): string => `lvl${level}`;
const nodeId = (index: number): string => `c${index}`;

/** True when the tower at column `index` (0 is the head sentinel) reaches this level. */
const reaches = (heights: readonly number[], index: number, level: number): boolean =>
  index === 0 || (heights[index - 1] ?? 1) > level;

/** One level as a linked list holding every column, so the panels stack in register. */
function levelSnapshot(
  level: number,
  keys: readonly number[],
  heights: readonly number[],
): LinkedSnapshot {
  const count = keys.length + 1;
  const values: NodeValue[] = [
    HEAD,
    ...keys.map((k, i) => (reaches(heights, i + 1, level) ? k : GAP)),
  ];
  let state = createLinkedSnapshot(values, { mode: 'list', idPrefix: 'c' });
  for (let i = 0; i < count; i++) {
    let to: string | null = null;
    if (reaches(heights, i, level)) {
      for (let j = i + 1; j < count; j++) {
        if (reaches(heights, j, level)) {
          to = nodeId(j);
          break;
        }
      }
    }
    state = applyLinkedEvent(state, { type: 'link', from: nodeId(i), to });
  }
  state = applyLinkedEvent(state, {
    type: 'layout',
    ids: Array.from({ length: count }, (_, i) => nodeId(i)),
  });
  state = applyLinkedEvent(state, { type: 'pointer', name: 'head', id: null });
  return applyLinkedEvent(state, { type: 'pointer', name: 'tail', id: null });
}

export interface SearchCost {
  /** Key comparisons, one per look to the right. */
  compares: number;
  /** Levels the search stepped down through. */
  drops: number;
  /** Columns the search moved right over, at any level. */
  hops: number;
}

/** The skip-list search, written from the definition and used to vet a generated list. */
export function skipSearch(
  keys: readonly number[],
  heights: readonly number[],
  target: number,
): SearchCost & { found: boolean; expressHops: number } {
  const count = keys.length + 1;
  const keyAt = (i: number): number => (i === 0 ? -Infinity : (keys[i - 1] ?? 0));
  const top = Math.max(...heights, 1) - 1;
  let at = 0;
  let compares = 0;
  let hops = 0;
  let expressHops = 0;
  let drops = 0;
  for (let level = top; level >= 0; level--) {
    for (;;) {
      let next = -1;
      for (let j = at + 1; j < count; j++) {
        if (reaches(heights, j, level)) {
          next = j;
          break;
        }
      }
      if (next < 0) break;
      compares += 1;
      if (keyAt(next) > target) break;
      at = next;
      hops += 1;
      if (level > 0) expressHops += 1;
    }
    if (level > 0) drops += 1;
  }
  return { compares, drops, hops, found: keyAt(at) === target, expressHops };
}

/** The same search along level 0 only, which is what a plain sorted linked list forces. */
export function flatSearch(
  keys: readonly number[],
  target: number,
): { compares: number; hops: number } {
  let compares = 0;
  let hops = 0;
  for (const key of keys) {
    compares += 1;
    if (key >= target) break;
    hops += 1;
  }
  return { compares, hops };
}

const SIZE = { min: 4, max: 14, default: 10 };

/**
 * Tower heights are coin flips, so a draw can land on a list with no express lane at all — every
 * tower of height one is a plain linked list wearing a hat. The draw is repeated until the list
 * has at least three levels, an express lane that is used, and two levels the search drops through,
 * which is the behaviour the page exists to show.
 */
export function generateSkipListInput(seed: number, size = SIZE.default): SkipListInput {
  const rng = createRng(seed);
  const n = Math.max(2, size);
  for (let attempt = 0; attempt < 400; attempt++) {
    const pool = new Set<number>();
    while (pool.size < n) pool.add(rng.int(10, 99));
    const keys = [...pool].sort((a, b) => a - b);
    const heights = keys.map(() => {
      let h = 1;
      while (h < MAX_HEIGHT && rng.next() < 0.5) h += 1;
      return h;
    });
    const tall = heights.filter((h) => h >= 2).length;
    if (Math.max(...heights) < 3 || tall < 2 || tall > n - 2) continue;
    for (let pick = n - 1; pick >= Math.floor(n / 2); pick--) {
      const target = keys[pick] ?? 0;
      const cost = skipSearch(keys, heights, target);
      if (!cost.found || cost.drops < 2 || cost.expressHops < 1) continue;
      if (cost.compares > flatSearch(keys, target).compares) continue;
      return { keys, heights, target };
    }
  }
  const keys = Array.from({ length: n }, (_, i) => 10 + i * 7);
  const heights = keys.map((_, i) => (i % 4 === 3 ? 3 : i % 2 === 1 ? 2 : 1));
  return { keys, heights, target: keys[n - 1] ?? 10 };
}

const skipListSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'keys',
      label: 'Keys (sorted)',
      size: SIZE,
      range: [10, 99],
      sorted: true,
      distinct: true,
    },
    {
      kind: 'intArray',
      key: 'heights',
      label: 'Tower heights, one per key',
      size: SIZE,
      range: [1, MAX_HEIGHT],
    },
    { kind: 'int', key: 'target', label: 'Key to search for', range: [1, 99], default: 60 },
  ],
};

export const skipList = defineAlgorithm({
  id: 'skip-list',
  name: 'Skip list',
  category: 'linked-list',
  structure: 'composite',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['probabilistic', 'ordered', 'express-lanes', 'linked-list'],
  source: { ts: source },
  inputSchema: skipListSchema,
  generateInput: (seed) => generateSkipListInput(seed),
  run(input: SkipListInput) {
    const keys = [...input.keys].sort((a, b) => a - b);
    const n = keys.length;
    const heights = keys.map((_, i) => Math.min(MAX_HEIGHT, Math.max(1, input.heights[i] ?? 1)));
    const target = input.target;
    const count = n + 1;
    const top = Math.max(...heights, 1) - 1;
    const keyAt = (i: number): number => (i === 0 ? -Infinity : (keys[i - 1] ?? 0));
    const nameOf = (i: number): string => (i === 0 ? 'the head' : String(keyAt(i)));
    const atLevel = (level: number): number[] =>
      Array.from({ length: count }, (_, i) => i).filter((i) => reaches(heights, i, level));

    const panels: Panel[] = [];
    for (let level = top; level >= 0; level--) {
      const size = atLevel(level).length - 1;
      panels.push({
        name: panelName(level),
        kind: 'linked',
        title:
          level === 0
            ? `Level 0 — every key, ${plural(size, 'link')} to walk`
            : `Level ${level} — ${plural(size, 'key')}`,
        state: levelSnapshot(level, keys, heights),
      });
    }
    const t = CompositeTracer.of(panels, {
      direction: 'column',
      weights: panels.map(() => 1),
    });
    const ev = (level: number, event: EventMap['linked']): PanelEvent => ({
      name: panelName(level),
      kind: 'linked',
      event,
    });
    /** Every level gets the same event, so a mark that means "the tower here" shows on all of them. */
    const all = (make: (level: number) => EventMap['linked'] | null): PanelEvent[] => {
      const out: PanelEvent[] = [];
      for (let level = top; level >= 0; level--) {
        const event = make(level);
        if (event !== null) out.push(ev(level, event));
      }
      return out;
    };

    const tower = (i: number): number[] =>
      Array.from({ length: top + 1 }, (_, level) => level).filter((level) =>
        reaches(heights, i, level),
      );
    const towerMark = (i: number | null, style: 'compare' | 'found'): PanelEvent[] =>
      all((level) => ({
        type: 'highlightNode',
        ids: i !== null && reaches(heights, i, level) ? [nodeId(i)] : [],
        style,
      }));

    t.line(L.search)
      .say(
        `A skip list is one sorted linked list with express lanes stacked over it. Level 0 holds all ` +
          `${plural(n, 'key')}; each key tossed a coin to decide how many lanes above that its tower ` +
          `reaches, so level 1 holds about half of them, level 2 about a quarter. The columns line up: ` +
          `a dot means the tower at that column stops below this level. Searching for ${target}.`,
      )
      .panels(...towerMark(null, 'found'));

    // ---- the search ------------------------------------------------------------------------
    let at = 0;
    let compares = 0;
    let hops = 0;
    let drops = 0;
    const visited = new Map<number, number[]>();
    const walked = new Map<number, [string, string][]>();
    const seen = (level: number): PanelEvent[] => [
      ev(level, {
        type: 'highlightNode',
        ids: [...(visited.get(level) ?? [])].map(nodeId),
        style: 'path',
      }),
      ev(level, { type: 'highlightEdge', edges: [...(walked.get(level) ?? [])], style: 'path' }),
    ];
    // The phases of a run: one per lane the search drops through, then the flat walk at the end.
    //
    // The lanes are counted, and the express descent is short by construction — that is what the
    // lanes are for — so two consecutive drops often fall inside the 9% of the track `StepAxis`
    // needs for a label, and below `lg` one of them is dropped: on seed 1 the axis reads
    // 'level 3, level 2, level 1, flat walk' with level 0 missing, and on seed 3 it loses level 1.
    // Left as it is. The labels are each true of the step they sit on, and the loss is the one
    // the rule was written to make: comb sort — the page named in `StepAxis`'s own comment — loses
    // 'gap 7' from 'gap 10, gap 7, gap 5, gap 3, gap 2, gap 1' on every one of its first six
    // seeds, and amortised doubling loses 'capacity 4' from a doubling sequence on all of its.
    // Thinning a counted descent below `lg` is what the catalogue already does with its own
    // exemplar; the alternative here is to stop naming the lanes, which would cost every reader
    // above `lg` the one structure this page is about.
    for (let level = top; level >= 0; level--) {
      visited.set(level, [at]);
      t.line(L.level)
        .say(
          `Drop to level ${level}` +
            (level === top
              ? `, the top lane, standing on ${nameOf(at)}.`
              : `, still standing on ${nameOf(at)}. Everything to the left of it is already ruled out — ` +
                'no key before it can be the one, so the search never looks left again.'),
        )
        .panels(
          ev(level, { type: 'pointer', name: 'here', id: nodeId(at) }),
          ...seen(level),
          ...(level === top ? [] : [ev(level + 1, { type: 'pointer', name: 'here', id: null })]),
        );
      // After the panels event, not before it: the lane the label names is the lane `here` is
      // standing on at the step the tick points at.
      t.phase(`level ${String(level)}`);
      if (level < top) drops += 1;
      for (;;) {
        let next = -1;
        for (let j = at + 1; j < count; j++) {
          if (reaches(heights, j, level)) {
            next = j;
            break;
          }
        }
        if (next < 0) {
          t.line(L.look)
            .say(
              // Level 0 is the last pass the outer loop runs, so neither way out of a lane can be
              // followed by a drop there; and since every column reaches level 0, running out of
              // lane there means standing on the last column of the list.
              level > 0
                ? `Nothing further along level ${level}, so there is nothing to compare. Drop a level.`
                : `Nothing further along level 0, and level 0 holds every key — so ${nameOf(at)} is ` +
                    `the last column and nothing in the list is past it. No level below to drop to ` +
                    'either: the walk ends here.',
            )
            .panels(...towerMark(null, 'compare'));
          break;
        }
        compares += 1;
        t.line(L.look)
          .say(`Look right along level ${level}: is ${keyAt(next)} still at or below ${target}?`)
          .panels(...towerMark(next, 'compare'));
        if (keyAt(next) > target) {
          t.line(L.look)
            .say(
              level > 0
                ? `${keyAt(next)} overshoots ${target}. The answer, if there is one, lies between here and ` +
                    'there — so drop a level, where the steps are shorter, and look again from the same place.'
                : `${keyAt(next)} overshoots ${target}. Level 0 holds every key, so there is nothing ` +
                    'between here and there, and no level below to drop to: the walk ends here.',
            )
            .panels(...towerMark(null, 'compare'));
          break;
        }
        const from = at;
        at = next;
        hops += 1;
        visited.set(level, [...(visited.get(level) ?? []), at]);
        walked.set(level, [...(walked.get(level) ?? []), [nodeId(from), nodeId(at)]]);
        t.line(L.right)
          .say(
            `${keyAt(next)} is not past ${target}, so move right` +
              (level > 0
                ? ` — and that one step skipped ${plural(next - from - 1, 'key', 'keys')} on level 0.`
                : '.'),
          )
          .panels(
            ev(level, { type: 'pointer', name: 'here', id: nodeId(at) }),
            ...seen(level),
            ...towerMark(null, 'compare'),
          );
      }
    }
    t.line(L.ret).panels(ev(0, { type: 'pointer', name: 'here', id: null }));

    const found = keyAt(at) === target;
    t.line(L.ret)
      .say(
        found
          ? `Level 0 is where every key lives, and the walk ended on ${target}. Found, after ` +
              `${plural(compares, 'comparison')} and ${plural(drops, 'drop')} down through the lanes.`
          : // The level-0 lane ended either on an overshoot, where the next key exists and is the
            // adjacent column, or on running out of columns, where there is no next key to blame.
            at === count - 1
            ? `The walk ended on ${nameOf(at)}, the last column on level 0, with no key after it ` +
              `at all — so ${target} is not in the list. That took ${plural(compares, 'comparison')}.`
            : `The walk ended on ${nameOf(at)} and the next key on level 0 is ${keyAt(at + 1)}, ` +
              `past ${target} — and level 0 holds every key, so ${target} is not in the list. ` +
              `That took ${plural(compares, 'comparison')}.`,
      )
      .panels(...towerMark(at, 'found'));

    // ---- the same search with no express lanes ----------------------------------------------
    t.line(L.flat)
      .say(
        'The same question asked of level 0 alone — which is exactly a sorted linked list, the thing ' +
          'a skip list is built on top of. It cannot jump, so it has to look at every key in turn.',
      )
      .panels(
        ...all((level) => (level === 0 ? null : { type: 'clear' })),
        ev(0, { type: 'highlightNode', ids: [], style: 'path' }),
        ev(0, { type: 'highlightEdge', edges: [], style: 'path' }),
      );
    t.phase('flat walk');
    let flat = 0;
    const flatSeen: number[] = [0];
    const flatEdges: [string, string][] = [];
    for (let i = 1; i < count; i++) {
      flat += 1;
      flatSeen.push(i);
      flatEdges.push([nodeId(i - 1), nodeId(i)]);
      t.line(L.flatWalk)
        .say(`Step ${flat} along level 0: ${keyAt(i)}.`)
        .panels(
          ev(0, { type: 'pointer', name: 'flat', id: nodeId(i) }),
          ev(0, { type: 'highlightNode', ids: flatSeen.map(nodeId), style: 'path' }),
          ev(0, { type: 'highlightEdge', edges: [...flatEdges], style: 'path' }),
        );
      if (keyAt(i) >= target) break;
    }
    t.line(L.flatRet)
      .say(
        `The flat walk needed ${plural(flat, 'comparison')} against the skip list's ${compares}. ` +
          `${plural(n, 'key')} is a small list and the gap is small with it: the skip list's ` +
          `${plural(hops, 'step')} across ${plural(top + 1, 'level')} against ${flat} steps along one. ` +
          'What matters is how the two grow — the flat walk in proportion to n, the skip search in ' +
          'proportion to its logarithm, because each lane up holds about half as many keys as the one ' +
          'below and each of them costs one comparison to leave.',
      )
      .panels(ev(0, { type: 'pointer', name: 'flat', id: null }));
    // The closing frame belongs to the search the page is about: the staircase down and right,
    // put back over every level, in place of the flat walk's trail along the bottom one.
    t.line(L.search)
      .say(
        'The search that matters is the one drawn again here: down and right, never left, never ' +
          'back up. Each drop happens where the lane runs out: either the next key in it ' +
          'overshoots the target, or there is no next key at all.',
      )
      .panels(
        ...Array.from({ length: top + 1 }, (_, i) => top - i).flatMap((level) => seen(level)),
        ...towerMark(at, 'found'),
      );
    t.auxiliary('cost', 'map', {
      'skip: comparisons': compares,
      'flat: comparisons': flat,
      'levels used': top + 1,
      // The tower the search came to rest on, not the tallest one in the list: it says how far
      // down the staircase had to walk before the target was under it.
      "target's tower": Math.max(...tower(at).map((l) => l + 1), 1),
    });
    return t.finish();
  },
});
