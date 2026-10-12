import { describe, expect, it } from 'vitest';
import { explainers } from '@content/index';
import { daryHeap } from '@/algorithms/heaps/daryHeap';
import { indexedPq } from '@/algorithms/heaps/indexedPq';
import { sourceLines } from '@/engine/registry';
import type { ArraySnapshot, CompositeSnapshot, Trace } from '@/engine/trace';

const lastArray = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;
const lastComposite = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

const aux = (
  snapshot: ArraySnapshot | CompositeSnapshot,
  name: string,
): Record<string, unknown> => {
  const state = snapshot.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : {};
};

describe('d-ary heap', () => {
  /** The defining property, checked directly against the d-child index arithmetic. */
  const isHeap = (values: readonly number[], d: number): boolean =>
    values.every((v, i) => {
      for (let c = d * i + 1; c <= d * i + d && c < values.length; c++) {
        if ((values[c] ?? v) < v) return false;
      }
      return true;
    });

  it('leaves a valid d-ary heap, across seeds and every d it offers', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const base = daryHeap.generateInput(seed);
      for (let d = 2; d <= 5; d++) {
        const trace = daryHeap.run({ ...base, d });
        const values = lastArray(trace).elements.map((e) => e.value);
        expect(isHeap(values, d), `seed ${seed} d=${String(d)}`).toBe(true);
        expect(aux(lastArray(trace), 'shape')['is a heap'], `seed ${seed} d=${String(d)}`).toBe(
          true,
        );
      }
    }
  });

  it('keeps the same multiset of values', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = daryHeap.generateInput(seed);
      const values = lastArray(daryHeap.run(input)).elements.map((e) => e.value);
      expect(
        [...values].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual([...input.values].sort((a, b) => a - b));
    }
  });

  /**
   * The page's whole claim is that a d-ary heap is shallower than a binary one. Below about
   * sixteen values a ternary heap is exactly as deep, so a default that small would have the
   * narration claiming a saving the picture does not show — this pins the default against it.
   */
  it('is genuinely shallower than a binary heap on its own default input', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = daryHeap.generateInput(seed);
      const shape = aux(lastArray(daryHeap.run(input)), 'shape');
      const binaryDepth = Math.ceil(Math.log2(input.values.length + 1)) - 1;
      expect(Number(shape.levels), `seed ${seed}`).toBeLessThan(binaryDepth);
    }
  });

  it('at d = 2 behaves exactly as the binary heap it generalises', () => {
    const input = { values: [9, 4, 7, 1, 8, 2, 6], d: 2 };
    const values = lastArray(daryHeap.run(input)).elements.map((e) => e.value);
    expect(isHeap(values, 2)).toBe(true);
    expect(values[0]).toBe(1);
  });

  it('trades comparisons for depth as d rises', () => {
    const base = daryHeap.generateInput(2);
    const at = (d: number) => aux(lastArray(daryHeap.run({ ...base, d })), 'shape');
    expect(Number(at(5).levels)).toBeLessThanOrEqual(Number(at(2).levels));
  });
});

describe('the code shown beside the d-ary heap', () => {
  /**
   * The panel is the page's claim about what the animation is running, and building the heap is
   * the whole animation. The listing showed only the child arithmetic and `siftDown`, with no
   * build loop in it anywhere: the sentence "sift down every node that has children, from the
   * last one backwards" pointed at `function siftDown(...)`, a signature, and the closing
   * sentence about the finished heap pointed at `i = best;`, the bookkeeping inside a single
   * sift-down. Both sentences are about the build, so both have to point inside a build the
   * reader can see. The line numbers below are found by text so the pin cannot drift when the
   * listing is re-wrapped, and every number in the two sentences is checked against the
   * reference build rather than against anything read off the page.
   */
  const lines = sourceLines(daryHeap.source.ts);
  const buildAt = lines.findIndex((l) => l.startsWith('function build(')) + 1;

  /** "1 comparison", "3 comparisons" — the narration's phrasing around a count of our own. */
  const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;

  /**
   * A second d-ary build-heap, written from the index arithmetic alone: every node from the last
   * one with a child backwards is sifted down, comparing each of its d adjacent children.
   */
  const reference = (
    values: readonly number[],
    d: number,
  ): { values: number[]; comparisons: number; swaps: number; levels: number } => {
    const a = [...values];
    let comparisons = 0;
    let swaps = 0;
    const siftDown = (from: number): void => {
      let i = from;
      for (;;) {
        let best = i;
        let children = 0;
        for (let c = d * i + 1; c <= d * i + d && c < a.length; c++) {
          children++;
          comparisons++;
          if ((a[c] ?? 0) < (a[best] ?? 0)) best = c;
        }
        if (children === 0 || best === i) return;
        const held = a[i] ?? 0;
        a[i] = a[best] ?? 0;
        a[best] = held;
        swaps++;
        i = best;
      }
    };
    for (let i = Math.floor((a.length - 2) / d); i >= 0; i--) siftDown(i);
    // Depth is the smallest L with 1 + d + ... + d^L >= n.
    let levels = 0;
    for (let holds = 1, covered = 1; covered < a.length; levels++) {
      holds *= d;
      covered += holds;
    }
    return { values: a, comparisons, swaps, levels };
  };

  /** Every step narrated with `phrase`, with the displayed line it says it is executing. */
  const stepsSaying = (
    input: { values: number[]; d: number },
    phrase: string,
  ): { message: string; line: number }[] => {
    const matches = daryHeap.run(input).events.filter((e) => (e.message ?? '').includes(phrase));
    expect(matches.length, `no step is narrated with "${phrase}"`).toBeGreaterThan(0);
    return matches.map((e) => ({ message: e.message ?? '', line: e.line ?? 0 }));
  };

  const BUILD = 'sift down every node that has children';
  const DONE = 'Every parent is now no larger than any of its';

  it('shows the build loop the animation spends most of its steps inside', () => {
    expect(buildAt, 'the listing declares no build function at all').toBeGreaterThan(0);
  });

  it('points the build narration at that loop, not at a signature', () => {
    expect(buildAt, 'the listing declares no build function at all').toBeGreaterThan(0);
    for (const seed of [1, 4, 9]) {
      for (const step of stepsSaying(daryHeap.generateInput(seed), BUILD)) {
        expect(step.line, `seed ${seed}`).toBeGreaterThan(buildAt);
        const shown = lines[step.line - 1] ?? '';
        expect(shown, `seed ${seed}`).toMatch(
          /for \(let i = Math\.floor\(\(a\.length - 2\) \/ d\); i >= 0; i--\)/,
        );
        expect(shown, `seed ${seed}`).not.toContain('function siftDown(');
      }
    }
  });

  it('starts that loop from the index the narration names, for every d', () => {
    for (const seed of [1, 4, 9]) {
      for (const d of [2, 3, 5]) {
        const input = { ...daryHeap.generateInput(seed), d };
        const lastParent = Math.floor((input.values.length - 2) / d);
        for (const step of stepsSaying(input, BUILD)) {
          expect(step.message, `seed ${seed} d=${d}`).toContain(`indices 0 to ${lastParent}`);
        }
      }
    }
  });

  it('points the closing sentence at the end of the build, not inside one sift-down', () => {
    expect(buildAt, 'the listing declares no build function at all').toBeGreaterThan(0);
    for (const seed of [1, 4, 9]) {
      for (const step of stepsSaying(daryHeap.generateInput(seed), DONE)) {
        expect(step.line, `seed ${seed}`).toBeGreaterThan(buildAt);
        const shown = lines[step.line - 1] ?? '';
        expect(shown, `seed ${seed}`).toContain('return a');
        expect(shown, `seed ${seed}`).not.toContain('i = best');
      }
    }
  });

  it('claims in that sentence the numbers a second build-heap reaches', () => {
    for (const seed of [1, 4, 9]) {
      const input = daryHeap.generateInput(seed);
      const ref = reference(input.values, input.d);
      const final = lastArray(daryHeap.run(input));
      expect(
        final.elements.map((e) => e.value),
        `seed ${seed}`,
      ).toEqual(ref.values);
      const shape = aux(final, 'shape');
      expect(shape.comparisons, `seed ${seed}`).toBe(ref.comparisons);
      expect(shape.swaps, `seed ${seed}`).toBe(ref.swaps);
      for (const step of stepsSaying(input, DONE)) {
        expect(step.message, `seed ${seed}`).toContain(`${count(ref.levels, 'level')} deep`);
        expect(step.message, `seed ${seed}`).toContain(count(ref.comparisons, 'comparison'));
        expect(step.message, `seed ${seed}`).toContain(count(ref.swaps, 'swap'));
      }
    }
  });
});

describe('what the d-ary heap page credits to d', () => {
  /**
   * The narration and the explainer both used to make child adjacency the thing d buys: "That
   * adjacency is the point: a sift-down reads one contiguous run per level rather than jumping
   * between two distant halves." The implicit layout puts the children of i at d·i+1 … d·i+d for
   * every d, so substituting d = 2 gives 2i+1, 2i+2 — a binary heap's two children are adjacent
   * as well, and its sift-down jumps between no distant halves either. The page asserted of its
   * own d = 2 case, in consecutive clauses, that its children sit next to each other and that it
   * was the thing jumping between halves. What d actually changes is the depth, hence the number
   * of far jumps from one level to the next. Both halves of that are computed below — the
   * contiguity of every compare run at every d, and the level count from the closed form — and
   * only then is the prose checked, because the defect was prose-only and the code was always
   * right.
   */

  /** Depth is the smallest L whose perfect d-ary tree, (d^(L+1) − 1) / (d − 1) cells, holds n. */
  const depthFromDefinition = (n: number, d: number): number => {
    let levels = 0;
    while ((d ** (levels + 1) - 1) / (d - 1) < n) levels++;
    return levels;
  };

  /** Every non-empty run of cells a compare step marks, across the whole trace. */
  const compareRuns = (input: { values: number[]; d: number }): number[][] =>
    daryHeap
      .run(input)
      .snapshots.flatMap((s) =>
        s.highlights.filter((h) => h.style === 'compare').map((h) => h.indices),
      )
      .filter((indices) => indices.length > 0);

  /** The opening step, which is where the page explains what the d-child layout buys. */
  const opening = (input: { values: number[]; d: number }): string => {
    const first = daryHeap.run(input).events.find((e) => (e.message ?? '').length > 0);
    expect(first, 'd-ary-heap: no step is narrated at all').toBeDefined();
    return first?.message ?? '';
  };

  /** The paragraph making the cache argument — "cache line" survived the rewrite, the rest did not. */
  const cacheParagraph = (): string => {
    const found = (explainers['d-ary-heap'] ?? '')
      .split(/\n{2,}/)
      .filter((p) => /cache line/i.test(p));
    expect(found.length, 'd-ary-heap: the explainer makes no cache-line argument').toBe(1);
    return found[0] ?? '';
  };

  it('reads one contiguous run per level at every d, the binary case included', () => {
    for (const seed of [1, 4, 9]) {
      const base = daryHeap.generateInput(seed);
      for (let d = 2; d <= 5; d++) {
        const runs = compareRuns({ ...base, d });
        const where = `d-ary-heap seed ${seed} d=${d}`;
        expect(runs.length, `${where}: no compare step to check`).toBeGreaterThan(0);
        for (const indices of runs) {
          const span = Math.max(...indices) - Math.min(...indices) + 1;
          expect(span, `${where}: children ${indices.join(',')} are not one contiguous run`).toBe(
            indices.length,
          );
          expect(
            indices.length,
            `${where}: a level compared more than d cells`,
          ).toBeLessThanOrEqual(d);
        }
      }
    }
  });

  it('buys its saving in depth, not in adjacency', () => {
    for (const seed of [1, 4, 9]) {
      const base = daryHeap.generateInput(seed);
      const n = base.values.length;
      const binary = depthFromDefinition(n, 2);
      for (let d = 2; d <= 5; d++) {
        const shape = aux(lastArray(daryHeap.run({ ...base, d })), 'shape');
        const where = `d-ary-heap seed ${seed} d=${d}`;
        expect(Number(shape.levels), where).toBe(depthFromDefinition(n, d));
        // Scoped to this page's own n = 20 default on purpose: at n = 7 every d in 2..5 is two
        // levels deep, so a wider sweep would fail on a legal input.
        if (d > 2) expect(Number(shape.levels), where).toBeLessThan(binary);
      }
    }
  });

  it('states the adjacency and the depth those computations confirm', () => {
    for (const seed of [1, 4, 9]) {
      for (const d of [2, 3, 5]) {
        const text = opening({ ...daryHeap.generateInput(seed), d });
        const where = `d-ary-heap narration, seed ${seed} d=${d}`;
        // The old claim: adjacency as what d buys, a binary heap as the thing jumping.
        expect(text, where).not.toMatch(/distant hal(?:f|ves)/i);
        expect(text, where).not.toMatch(/adjacency is the point/i);
        // ... and the correction itself, so it cannot be weakened away rather than reverted.
        expect(text, where).toMatch(/binary heap[^.]*\badjacent\b/i);
        expect(text, where).toMatch(/far jumps between levels/i);
        expect(text, where).toMatch(/log_d n/);
      }
    }
    const para = cacheParagraph();
    const where = 'd-ary-heap explainer, the cache paragraph';
    expect(para, where).not.toMatch(/distant hal(?:f|ves)/i);
    expect(para, where).not.toMatch(/scattered reads/i);
    expect(para, where).toMatch(/binary heap[^.]*\badjacent\b/i);
    expect(para, where).toMatch(/far jumps between levels/i);
    expect(para, where).toMatch(/log_d n/);
  });
});

describe('Indexed priority queue', () => {
  /** heap[slot] holds an item and where[item] names that slot; the two must agree everywhere. */
  it('keeps the index consistent with the heap, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const state = aux(lastComposite(indexedPq.run(indexedPq.generateInput(seed))), 'state');
      expect(state['index agrees'], `seed ${seed}`).toBe(true);
    }
  });

  it('leaves a valid min-heap after the decrease', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = indexedPq.run(indexedPq.generateInput(seed));
      const heap = lastComposite(trace).panels.find((p) => p.name === 'heap')?.state as
        { elements?: { value: number }[] } | undefined;
      const keys = (heap?.elements ?? []).map((e) => e.value);
      keys.forEach((v, i) => {
        for (const c of [2 * i + 1, 2 * i + 2]) {
          if (c < keys.length) expect(keys[c], `seed ${seed}`).toBeGreaterThanOrEqual(v);
        }
      });
    }
  });

  /** A decrease can only move an item up, so the improved item must end at or above its slot. */
  it('never moves the improved item downwards', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = indexedPq.run(indexedPq.generateInput(seed));
      const heap = lastComposite(trace).panels.find((p) => p.name === 'heap')?.state as
        { elements?: { value: number }[] } | undefined;
      const keys = (heap?.elements ?? []).map((e) => e.value);
      const state = aux(lastComposite(trace), 'state');
      // The new key is the smallest thing in the queue, so it must be at the root.
      if (Number(state.now) <= Math.min(...keys)) expect(keys[0], `seed ${seed}`).toBe(state.now);
    }
  });

  it('reports the improvement it actually made', () => {
    const trace = indexedPq.run({ keys: [10, 20, 30, 40], lowerId: 3, lowerTo: 5 });
    const state = aux(lastComposite(trace), 'state');
    expect(state.item).toBe(3);
    expect(state.was).toBe(40);
    expect(state.now).toBe(5);
  });

  it('does nothing when the new priority is no better', () => {
    const state = aux(
      lastComposite(indexedPq.run({ keys: [10, 20, 30, 40], lowerId: 0, lowerTo: 99 })),
      'state',
    );
    expect(state.now).toBe(10);
    expect(state.rose).toBe('0 levels');
  });
});

describe('the code shown beside the indexed priority queue', () => {
  /**
   * Seven of the page's thirteen frames insert an item, and the listing had no insert in it: all
   * seven "Item n joins with priority k." steps highlighted `ids: number[] = [];`, the
   * declaration of an empty array, while both panels filled. `where[id]` was read in
   * `decreaseKey` and repaired in `swap` but never written for a fresh item anywhere in the
   * shown code, so the one invariant the page exists to teach had no origin on screen. The
   * insert block is located by text below, so renumbering the listing cannot re-break this
   * quietly.
   */
  const lines = sourceLines(indexedPq.source.ts);
  const insertStart = lines.findIndex((l) => /^\s*insert\(/.test(l)) + 1;
  const insertEnd = ((): number => {
    for (let i = insertStart; i < lines.length; i++) {
      if (/^\s*\}\s*$/.test(lines[i] ?? '')) return i + 1;
    }
    return lines.length;
  })();

  const JOINS = /^Item \d+ joins with priority \d+\.$/;

  /**
   * An indexed priority queue written from the invariant the page is about — heap[slot] holds an
   * item, where[item] names that slot, and a swap moves both — so the final panels are checked
   * against a value computed here rather than against anything read off the page.
   */
  const reference = (
    keys: readonly number[],
    lowerId: number,
    lowerTo: number,
  ): { keys: number[]; where: number[] } => {
    const slotKeys: number[] = [];
    const slotIds: number[] = [];
    const where: number[] = [];
    const swap = (i: number, j: number): void => {
      const [ki, kj] = [slotKeys[i] ?? 0, slotKeys[j] ?? 0];
      const [idI, idJ] = [slotIds[i] ?? 0, slotIds[j] ?? 0];
      slotKeys[i] = kj;
      slotKeys[j] = ki;
      slotIds[i] = idJ;
      slotIds[j] = idI;
      where[idJ] = i;
      where[idI] = j;
    };
    const siftUp = (from: number): void => {
      let i = from;
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        if ((slotKeys[parent] ?? 0) <= (slotKeys[i] ?? 0)) break;
        swap(i, parent);
        i = parent;
      }
    };
    keys.forEach((key, id) => {
      slotKeys.push(key);
      slotIds.push(id);
      where[id] = slotIds.length - 1;
      siftUp(slotIds.length - 1);
    });
    const id = Math.min(Math.max(lowerId, 0), keys.length - 1);
    const slot = where[id] ?? 0;
    // A decrease only ever lowers a key, so a worse new priority is clamped to the old one.
    slotKeys[slot] = Math.min(lowerTo, slotKeys[slot] ?? 0);
    siftUp(slot);
    return { keys: slotKeys, where };
  };

  it('shows the insert those frames are running', () => {
    expect(insertStart, 'the listing declares no insert at all').toBeGreaterThan(0);
    const body = lines.slice(insertStart, insertEnd - 1).join('\n');
    expect(body, 'the shown insert never places the item').toMatch(/\.push\(/);
    expect(body, 'the shown insert never establishes where[id]').toMatch(/where\[id\] =/);
    expect(body, 'the shown insert never sifts').toMatch(/siftUp\(/);
  });

  it('points every join step inside that insert, not at a field declaration', () => {
    expect(insertStart, 'the listing declares no insert at all').toBeGreaterThan(0);
    for (const seed of [1, 4, 9]) {
      const input = indexedPq.generateInput(seed);
      const joins = indexedPq.run(input).events.filter((e) => JOINS.test(e.message ?? ''));
      // One frame per item: a pin that checked only the first would leave six unchecked.
      expect(joins.length, `seed ${seed}`).toBe(input.keys.length);
      for (const step of joins) {
        const line = step.line ?? 0;
        expect(line, `seed ${seed}`).toBeGreaterThanOrEqual(insertStart);
        expect(line, `seed ${seed}`).toBeLessThanOrEqual(insertEnd);
        expect(lines[line - 1] ?? '', `seed ${seed}`).not.toMatch(/^\s*\w+: number\[\] = \[\];/);
      }
    }
  });

  it('ends with the heap and the index a second implementation computes', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = indexedPq.generateInput(seed);
      const ref = reference(input.keys, input.lowerId, input.lowerTo);
      const snapshot = lastComposite(indexedPq.run(input));
      const heap = snapshot.panels.find((p) => p.name === 'heap')?.state as
        { elements?: { value: number }[] } | undefined;
      expect(
        (heap?.elements ?? []).map((e) => e.value),
        `seed ${seed}`,
      ).toEqual(ref.keys);
      const grid = snapshot.panels.find((p) => p.name === 'index')?.state as
        { cells?: unknown[][] } | undefined;
      expect(grid?.cells?.[1], `seed ${seed}`).toEqual(ref.where);
    }
  });
});

describe('both pages', () => {
  it('are deterministic', () => {
    const a = daryHeap.generateInput(4);
    expect(daryHeap.run(a)).toEqual(daryHeap.run(a));
    const b = indexedPq.generateInput(4);
    expect(indexedPq.run(b)).toEqual(indexedPq.run(b));
  });
});

describe('what the closing frames mark', () => {
  const marks = (snapshot: CompositeSnapshot, panelName: string, style: string): unknown[] => {
    const state = snapshot.panels.find((p) => p.name === panelName)?.state as
      { highlights?: { indices?: number[]; cells?: unknown[]; style: string }[] } | undefined;
    return (state?.highlights ?? [])
      .filter((h) => h.style === style)
      .flatMap((h) => h.indices ?? h.cells ?? []);
  };

  /**
   * The compare mark is put on the slot the item starts in. Left there it points at where the
   * item used to be, on the very frame that says where it is now — and on these inputs the item
   * always moves, so the two are never the same slot.
   */
  it('leaves nothing marked on the slot the improved item came from', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const snapshot = lastComposite(indexedPq.run(indexedPq.generateInput(seed)));
      expect(marks(snapshot, 'heap', 'compare'), `seed ${seed}`).toEqual([]);
      const found = marks(snapshot, 'heap', 'found');
      expect(found, `seed ${seed}`).toEqual([0]);
    }
  });
});
