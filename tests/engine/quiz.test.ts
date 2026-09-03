import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { buildQuestions, MAX_QUESTIONS, nextQuestion, questionAt } from '@/engine/quiz';
import type { Trace } from '@/engine/trace';

const run = (id: string, seed = 3): Trace => {
  const meta = registry.byId(id);
  if (!meta) throw new Error(id);
  return meta.run(meta.generateInput(seed));
};

describe('quiz questions', () => {
  it('asks swap-or-keep after array comparisons and answers from the following swap', () => {
    const trace = run('bubble-sort');
    const qs = buildQuestions(trace);
    expect(qs.length).toBeGreaterThan(0);
    expect(qs.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    for (const q of qs) {
      expect(q.kind).toBe('swap');
      const compare = trace.events[q.pauseAt - 1];
      expect(compare?.type).toBe('compare');
      const between = trace.events.slice(q.pauseAt, q.revealTo);
      const swapped = between.some((e) => e.type === 'swap');
      expect(q.answer).toBe(swapped ? 'swap' : 'keep');
      expect(q.revealTo).toBeGreaterThan(q.pauseAt);
      expect(q.revealTo).toBeLessThanOrEqual(trace.events.length);
    }
    const pauses = qs.map((q) => q.pauseAt);
    expect([...pauses].sort((a, b) => a - b)).toEqual(pauses);
  });

  it('asks which node is visited next on graphs and trees with the true node among distinct choices', () => {
    // Algorithms whose next node is not already pointed at when the question is asked.
    for (const id of ['bfs', 'dfs-iterative', 'bst-traversal', 'dijkstra']) {
      const trace = run(id);
      const qs = buildQuestions(trace).filter((q) => q.kind === 'visit');
      expect(qs.length, id).toBeGreaterThan(0);
      for (const q of qs) {
        expect(trace.events[q.revealTo - 1]?.type).toBe('visit');
        expect(q.choices.map((c) => c.id)).toContain(q.answer);
        expect(new Set(q.choices.map((c) => c.label)).size).toBe(q.choices.length);
        expect(q.choices.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('asks for cell values on grids and slots on hash tables', () => {
    const grid = buildQuestions(run('fibonacci-tabulation'));
    expect(grid.length).toBeGreaterThan(0);
    for (const q of grid) {
      expect(q.kind).toBe('cell');
      expect(q.choices.map((c) => c.id)).toContain(q.answer);
      expect(new Set(q.choices.map((c) => c.id)).size).toBe(q.choices.length);
    }
    const hash = buildQuestions(run('hash-chaining'));
    expect(hash.length).toBeGreaterThan(0);
    for (const q of hash) {
      expect(q.kind).toBe('slot');
      expect(q.choices.map((c) => c.id)).toContain(q.answer);
    }
  });

  it('asks nothing on composite traces, thins long traces evenly, and finds the next question', () => {
    expect(buildQuestions(run('heap-sort'))).toEqual([]);
    const trace = run('bubble-sort', 7);
    const all = buildQuestions(trace, Infinity);
    const thinned = buildQuestions(trace, 4);
    expect(thinned).toHaveLength(Math.min(4, all.length));
    expect(nextQuestion(thinned, 0)?.pauseAt).toBe(thinned[0]?.pauseAt);
    expect(nextQuestion(thinned, trace.events.length + 1)).toBeNull();
    expect(questionAt(trace, trace.events.length)).toBeNull();
  });
});

/** Anything the algorithm has pointed at, highlighted, or already visited is on screen. */
function revealedIds(snapshot: unknown): Set<string> {
  const s = snapshot as {
    pointers?: Record<string, unknown>;
    highlights?: { ids?: string[]; slots?: number[]; cells?: [number, number][] }[];
    visited?: string[];
  };
  const out = new Set<string>();
  for (const v of Object.values(s.pointers ?? {})) out.add(String(v));
  for (const h of s.highlights ?? []) {
    for (const id of h.ids ?? []) out.add(id);
    for (const slot of h.slots ?? []) out.add(String(slot));
  }
  for (const id of s.visited ?? []) out.add(id);
  return out;
}

describe('review follow-ups', () => {
  it('never asks a question whose answer is already pointed at or highlighted on screen', () => {
    for (const meta of registry.all) {
      for (const seed of [1, 3, 7]) {
        const trace = meta.run(meta.generateInput(seed));
        for (const q of buildQuestions(trace)) {
          if (q.kind === 'swap' || q.kind === 'cell') continue;
          const shown =
            q.pauseAt === 0 ? trace.initial : (trace.snapshots[q.pauseAt - 1] ?? trace.initial);
          expect(revealedIds(shown), `${meta.id} seed ${seed} at ${q.pauseAt}`).not.toContain(
            q.answer,
          );
        }
      }
    }
  });

  it('asks nothing when the compared pair is not the pair that moves', () => {
    for (const id of ['selection-sort', 'merge-sort', 'rabin-karp', 'naive-pattern-matching']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      for (const seed of [1, 3, 7]) {
        expect(buildQuestions(meta.run(meta.generateInput(seed))), id).toEqual([]);
      }
    }
    // Bubble and insertion sort swap exactly the pair they compare, so they keep their questions.
    for (const id of ['bubble-sort', 'insertion-sort']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      const qs = buildQuestions(meta.run(meta.generateInput(3)));
      expect(new Set(qs.map((q) => q.answer)), id).toEqual(new Set(['swap', 'keep']));
    }
  });

  it('always leaves room to advance, and never offers a set with a single answer', () => {
    for (const meta of registry.all) {
      for (const seed of [1, 3, 7]) {
        const qs = buildQuestions(meta.run(meta.generateInput(seed)));
        for (const q of qs) {
          expect(q.revealTo, `${meta.id} ${q.pauseAt}`).toBeGreaterThan(q.pauseAt);
          expect(q.choices.map((c) => c.id)).toContain(q.answer);
          expect(q.choices.length).toBeGreaterThanOrEqual(2);
        }
        for (const [k, q] of qs.entries()) {
          const prev = qs[k - 1];
          if (prev) expect(q.pauseAt).toBeGreaterThan(prev.revealTo);
        }
        if (qs.length > 2)
          expect(new Set(qs.map((q) => q.answer)).size, meta.id).toBeGreaterThan(1);
      }
    }
  });
});
