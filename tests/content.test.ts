import { describe, expect, it } from 'vitest';
import { explainers, REQUIRED_SECTIONS } from '@content/index';
import { registry } from '@/algorithms';
import { generateGraph } from '@/algorithms/graphs/generate';
import { zeroOneBfs } from '@/algorithms/graphs/zeroOneBfs';
import { createGraphSnapshot, neighbors, type GraphSpec } from '@/engine/reducers/graph';
import type { Trace } from '@/engine/trace';

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe('explainers', () => {
  it('every algorithm has an explainer with the required sections in order, and no stray files', () => {
    const ids = new Set(registry.all.map((a) => a.id));
    const files = Object.keys(explainers).filter((k) => !k.startsWith('_'));
    for (const id of ids) expect(files, `content/${id}.md is missing`).toContain(id);
    for (const file of files) expect(ids, `content/${file}.md names no algorithm`).toContain(file);
    for (const id of ids) {
      const text = explainers[id] ?? '';
      const headings = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]?.trim());
      expect(headings, `sections of ${id}`).toEqual([...REQUIRED_SECTIONS]);
      expect(text.startsWith('# '), `${id} starts with a title`).toBe(true);
      expect(
        /^## Pseudocode\r?\n(\r?\n)*```/m.test(text),
        `${id} has a fenced pseudocode block`,
      ).toBe(true);
      const count = words(text);
      expect(count, `${id} word count`).toBeGreaterThanOrEqual(150);
      expect(count, `${id} word count`).toBeLessThanOrEqual(420);
      expect(text, `${id} mentions no assistant`).not.toMatch(
        /\b(ai|assistant|chatgpt|claude|llm)\b/i,
      );
    }
  });
});

/** Body of one `## Section` of an explainer, up to the next heading. */
const section = (id: string, name: string) =>
  (explainers[id] ?? '')
    .split(/^## /m)
    .find((part) => part.startsWith(name))
    ?.slice(name.length) ?? '';

/**
 * 0-1 BFS: two sentences of the explainer state facts about the algorithm rather than about the
 * picture, so they are pinned to the algorithm. `runDeque` is a second reading of the displayed
 * source (src/algorithms/graphs/zeroOneBfs.ts) with one addition — it remembers the key each
 * entry was queued with, which the real deque does not store and the deque panel does not show.
 * Both claims turn on exactly that distinction, so a test blind to the keys cannot check them.
 */
interface Entry {
  id: string;
  key: number;
}

interface DequeRun {
  dist: Map<string, number>;
  /** The queued keys, front to back, after every pop and every push. */
  states: number[][];
  /** Pops of an entry whose vertex had already been improved below the key it was queued with. */
  stalePops: number;
  /** Relaxations that succeeded during such a pop. The page says there are none. */
  staleRelaxations: number;
  /** Times each vertex was queued, and times each was popped. */
  queued: Map<string, number>;
  pops: Map<string, number>;
  /** Improvements that pushed an already-queued vertex to the back instead of the front. */
  toBack: number;
}

function runDeque(spec: GraphSpec, start: string): DequeRun {
  const state = createGraphSnapshot({ ...spec, weighted: true });
  const dist = new Map<string, number>([[start, 0]]);
  const deque: Entry[] = [{ id: start, key: 0 }];
  const run: DequeRun = {
    dist,
    states: [],
    stalePops: 0,
    staleRelaxations: 0,
    queued: new Map([[start, 1]]),
    pops: new Map(),
    toBack: 0,
  };
  const record = () => run.states.push(deque.map((e) => e.key));
  record();
  while (deque.length > 0) {
    const front = deque.shift();
    if (front === undefined) break;
    const d = dist.get(front.id) ?? 0;
    const stale = d < front.key;
    if (stale) run.stalePops += 1;
    run.pops.set(front.id, (run.pops.get(front.id) ?? 0) + 1);
    record();
    for (const nb of neighbors(state, front.id)) {
      const w = nb.weight ?? 1;
      const nd = d + w;
      if (nd < (dist.get(nb.to) ?? Infinity)) {
        if (stale) run.staleRelaxations += 1;
        const pending = deque.some((e) => e.id === nb.to);
        dist.set(nb.to, nd);
        if (w === 0) deque.unshift({ id: nb.to, key: nd });
        else {
          deque.push({ id: nb.to, key: nd });
          if (pending) run.toBack += 1;
        }
        run.queued.set(nb.to, (run.queued.get(nb.to) ?? 0) + 1);
        record();
      }
    }
  }
  return run;
}

/** Widest gap between the keys of any one deque state: 0 or 1 while the invariant holds. */
const keySpan = (run: DequeRun) =>
  Math.max(
    0,
    ...run.states.filter((s) => s.length > 0).map((s) => Math.max(...s) - Math.min(...s)),
  );
/** Deque states that run downhill front to back. */
const outOfOrder = (run: DequeRun) =>
  run.states.filter((s) => s.some((k, i) => i > 0 && k < (s[i - 1] ?? k))).length;
const most = (counts: Map<string, number>) => Math.max(0, ...counts.values());

/** Distances the traced run itself reports, read off the last snapshot's node meta. */
const traceDistances = (trace: Trace<'graph'>) => {
  const s = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return new Map(
    Object.values(s.nodes)
      .filter((n) => typeof n.meta.d === 'number')
      .map((n) => [n.id, Number(n.meta.d)] as const),
  );
};

/** The deque panel as a reader of the page sees it: one `label:currentDistance` cell per entry. */
const panels = (trace: Trace<'graph'>) =>
  trace.snapshots
    .map((s) => s.auxiliary.deque?.state)
    .filter((state): state is string[] => Array.isArray(state))
    .map((state) =>
      state.map((cell) => {
        const [label = '', d = ''] = cell.split(':');
        return { label, d: Number(d) };
      }),
    );

const firstNode = (spec: GraphSpec) => spec.nodes[0]?.id ?? '';

/**
 * Four nodes that reach the re-queue deterministically, where no seed of the page's own generator
 * is needed: B is queued at the back with key 1, C is then reached for free, and C improves B to
 * 0, which queues B again at the front and leaves the key-1 entry behind it.
 */
const HAND_GRAPH: GraphSpec = {
  directed: false,
  weighted: true,
  nodes: [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }],
  edges: [
    { from: 'A', to: 'B', weight: 1 },
    { from: 'A', to: 'D', weight: 1 },
    { from: 'A', to: 'C', weight: 0 },
    { from: 'C', to: 'B', weight: 0 },
  ],
};

const PAGE = 'content/zero-one-bfs.md';

describe('0-1 BFS explainer', () => {
  it('ties the deque order to the key each vertex was queued with, not the distance shown', () => {
    // True of the keys: non-decreasing front to back, never spanning more than one. Seeds 2 and 4
    // are the ones that re-queue a vertex at all; 9 never does, so it only tests breadth.
    for (const seed of [2, 4, 9]) {
      const input = zeroOneBfs.generateInput(seed);
      const run = runDeque(input.graph, firstNode(input.graph));
      expect(
        traceDistances(zeroOneBfs.run(input)),
        `${PAGE}: seed ${seed} re-run faithfully`,
      ).toEqual(run.dist);
      expect(
        keySpan(run),
        `${PAGE}: seed ${seed} queued keys span two distances`,
      ).toBeLessThanOrEqual(1);
      expect(outOfOrder(run), `${PAGE}: seed ${seed} queued keys run front to back`).toBe(0);
    }

    // Not true of the distance each entry currently holds, which is what the panel prints: seed 2
    // draws `C:0 | G:1 | B:1 | C:0`, a zero sitting behind two ones, with C in two slots at once.
    const seen = panels(zeroOneBfs.run(zeroOneBfs.generateInput(2)));
    const downhill = seen.filter((row) =>
      row.some((c, i) => i > 0 && c.d < (row[i - 1]?.d ?? c.d)),
    );
    const twice = seen.filter((row) => new Set(row.map((c) => c.label)).size < row.length);
    expect(
      downhill.length,
      `${PAGE}: seed 2 panel goes out of order by current distance`,
    ).toBeGreaterThan(0);
    expect(twice.length, `${PAGE}: seed 2 panel holds one vertex twice`).toBeGreaterThan(0);

    // So the page has to say which of the two orders it means.
    const intuition = section('zero-one-bfs', 'Intuition');
    expect(intuition, `${PAGE}: Intuition attributes the order to the queued distance`).toMatch(
      /queued with/,
    );
    expect(intuition, `${PAGE}: Intuition keeps the two-consecutive-distances invariant`).toMatch(
      /at most two consecutive distances/,
    );
    expect(
      intuition,
      `${PAGE}: the deque does not hold two consecutive distances — the panel above proves it`,
    ).not.toMatch(/deque therefore holds/i);
  });

  it('says an improved vertex is queued again at the front, its stale entry relaxing nothing', () => {
    const hand = runDeque(HAND_GRAPH, 'A');
    expect(hand.dist, `${PAGE}: hand-case distances`).toEqual(
      new Map([
        ['A', 0],
        ['B', 0],
        ['C', 0],
        ['D', 1],
      ]),
    );
    expect(most(hand.queued), `${PAGE}: the hand case queues B a second time`).toBe(2);
    expect(hand.toBack, `${PAGE}: an improvement never queues to the back`).toBe(0);
    expect(hand.stalePops, `${PAGE}: the hand case leaves a stale entry behind`).toBe(1);
    expect(hand.staleRelaxations, `${PAGE}: the stale pop relaxes nothing`).toBe(0);

    // The same two facts on the canvas: B occupies both front slots, and is taken twice.
    const trace = zeroOneBfs.run({ graph: HAND_GRAPH });
    expect(
      panels(trace).map((row) => row.map((c) => `${c.label}:${c.d}`).join(' | ')),
      `${PAGE}: the hand case draws B twice over`,
    ).toContain('B:0 | B:0 | D:1');
    expect(
      trace.events.filter((e) => e.message === 'Take B from the front (distance 0).').length,
      `${PAGE}: B is taken from the front twice`,
    ).toBe(2);

    // And across every seed the page's generator offers.
    let stale = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const input = zeroOneBfs.generateInput(seed);
      const run = runDeque(input.graph, firstNode(input.graph));
      stale += run.stalePops;
      expect(run.staleRelaxations, `${PAGE}: seed ${seed} stale pops relax nothing`).toBe(0);
      expect(run.toBack, `${PAGE}: seed ${seed} improves only to the front`).toBe(0);
      expect(
        most(run.queued),
        `${PAGE}: seed ${seed} queues a vertex at most twice`,
      ).toBeLessThanOrEqual(2);
    }
    expect(stale, `${PAGE}: the seeds do reach a stale pop`).toBeGreaterThan(0);

    const intuition = section('zero-one-bfs', 'Intuition');
    expect(
      intuition,
      `${PAGE}: Intuition says the improved vertex is queued again at the front`,
    ).toMatch(/again at the front/);
    expect(intuition, `${PAGE}: Intuition names the stale entry left behind`).toMatch(
      /stale entry/,
    );
    expect(intuition, `${PAGE}: Intuition says the stale entry relaxes nothing`).toMatch(
      /relaxes nothing/,
    );
  });

  it('blames a third distinct weight for breaking the invariant, not weights of 2 or more', () => {
    // {0, 2} is the same algorithm at twice the spacing: every distance doubles, the keys stay in
    // order, and no vertex is queued a third time.
    for (let seed = 1; seed <= 12; seed++) {
      const input = zeroOneBfs.generateInput(seed);
      const doubled: GraphSpec = {
        ...input.graph,
        edges: input.graph.edges.map((e) => ({ ...e, weight: (e.weight ?? 1) * 2 })),
      };
      const base = traceDistances(zeroOneBfs.run(input));
      expect(
        traceDistances(zeroOneBfs.run({ graph: doubled })),
        `${PAGE}: {0, 2} distances double at seed ${seed}`,
      ).toEqual(new Map([...base].map(([id, d]) => [id, d * 2] as const)));
      const run = runDeque(doubled, firstNode(doubled));
      expect(outOfOrder(run), `${PAGE}: {0, 2} keeps the deque in order at seed ${seed}`).toBe(0);
      expect(
        keySpan(run),
        `${PAGE}: {0, 2} keys stay one level apart at seed ${seed}`,
      ).toBeLessThanOrEqual(2);
      expect(most(run.queued), `${PAGE}: {0, 2} queues a vertex at most twice`).toBeLessThanOrEqual(
        2,
      );
    }

    // A third weight is what breaks it. These keys are not consecutive...
    const three = generateGraph('connected', 3, 7, { weighted: true, weightRange: [0, 2] });
    expect(new Set(three.edges.map((e) => e.weight)), `${PAGE}: three weights present`).toEqual(
      new Set([0, 1, 2]),
    );
    expect(
      keySpan(runDeque(three, firstNode(three))),
      `${PAGE}: a third weight leaves non-consecutive keys in the deque`,
    ).toBeGreaterThan(1);
    // ...and the ceiling of two pops per vertex, which the O(V + E) bound rests on, goes with it.
    const repopped = generateGraph('connected', 2, 5, { weighted: true, weightRange: [0, 2] });
    expect(
      most(runDeque(repopped, firstNode(repopped)).pops),
      `${PAGE}: a third weight pops a vertex more than twice`,
    ).toBeGreaterThan(2);

    const pitfalls = section('zero-one-bfs', 'Pitfalls');
    expect(pitfalls, `${PAGE}: the pitfall names the third distinct weight`).toMatch(
      /third distinct weight/i,
    );
    expect(pitfalls, `${PAGE}: the pitfall keeps the {0, c} rescue`).toMatch(/divide through by/i);
    expect(pitfalls, `${PAGE}: {0, 2} is handled above, so the page must not deny it`).not.toMatch(
      /not extend to weights/i,
    );
    expect(pitfalls, `${PAGE}: {0, 2} is handled above, so the page must not deny it`).not.toMatch(
      /weights of .?2.? or more/i,
    );
  });
});
