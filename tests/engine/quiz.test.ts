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
    for (const id of ['bfs', 'dfs-recursive', 'bst-traversal', 'linked-list-traverse']) {
      const trace = run(id);
      const qs = buildQuestions(trace).filter((q) => q.kind === 'visit');
      expect(qs.length, id).toBeGreaterThan(0);
      for (const q of qs) {
        const ev = trace.events[q.pauseAt];
        expect(ev?.type).toBe('visit');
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
