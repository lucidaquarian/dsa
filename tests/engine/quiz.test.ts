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

  it('asks no swap question when the compared pair is not the pair that moves', () => {
    // These pages shift with `set`, or compare a pair one of which never moves, so predicting a
    // swap from a comparison would be predicting something that does not happen. They may still
    // be asked about where a pointer goes or what is written — those are different questions
    // with their own guards, and before them these pages had no quiz at all.
    for (const id of ['selection-sort', 'merge-sort', 'rabin-karp', 'naive-pattern-matching']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      for (const seed of [1, 3, 7]) {
        const trace = meta.run(meta.generateInput(seed));
        for (const q of buildQuestions(trace).filter((s) => s.kind === 'swap')) {
          // A swap question that does survive has to be telling the truth: read the trace forward
          // from the comparison and check that what happens is what the answer says happens.
          const from = q.pauseAt - 1;
          const compared = trace.events[from];
          if (compared?.type !== 'compare')
            throw new Error(`${id}: not a comparison at ${String(from)}`);
          const [x, y] = compared.indices;
          let actually = 'keep';
          for (let k = from + 1; k < trace.events.length; k++) {
            const next = trace.events[k];
            if (!next || next.type === 'compare') break;
            if (next.type === 'swap') {
              const [a, b] = next.indices;
              actually = (a === x && b === y) || (a === y && b === x) ? 'swap' : 'other';
              break;
            }
          }
          expect(actually, `${id} seed ${String(seed)} at ${String(from)}`).toBe(q.answer);
        }
      }
    }
    // Bubble and insertion sort swap exactly the pair they compare, so they keep their swap
    // questions — and both answers are asked, which is what stops the set being guessable.
    for (const id of ['bubble-sort', 'insertion-sort']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      const qs = buildQuestions(meta.run(meta.generateInput(3))).filter((q) => q.kind === 'swap');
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

/**
 * Two thirds of the catalogue had no quiz at all, and the cause was one line: a set of questions
 * whose answers are all the same is dropped, because guessing one label would score full marks
 * without reading anything. On a search nothing swaps, so every comparison question answered "they
 * stay where they are" and the whole set went. The guard is right; what was missing was a question
 * with more than one answer on a page that does not swap.
 */
describe('the questions a page that never swaps can still be asked', () => {
  it('answers a pointer question with where the pointer actually goes', () => {
    for (const id of ['binary-search', 'linear-search', 'jump-search', 'two-pointers']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      for (const seed of [1, 3, 7]) {
        const trace = meta.run(meta.generateInput(seed)) as Trace<'array'>;
        for (const q of buildQuestions(trace).filter((s) => s.kind === 'pointer')) {
          // The answer has to be what the trace does next, not merely a plausible index: read
          // forward to the pointer move the question is about.
          const moved = trace.events
            .slice(q.pauseAt)
            .find((e) => e.type === 'pointer' && e.index !== null);
          expect(moved?.type, `${id} at ${String(q.pauseAt)}`).toBe('pointer');
          if (moved?.type === 'pointer') {
            expect(String(moved.index), `${id} at ${String(q.pauseAt)}`).toBe(q.answer);
          }
        }
      }
    }
  });

  it('answers a write question with the value actually written', () => {
    for (const id of ['merge-sort', 'counting-sort', 'insertion-sort']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      for (const seed of [1, 3, 7]) {
        const trace = meta.run(meta.generateInput(seed)) as Trace<'array'>;
        for (const q of buildQuestions(trace).filter((s) => s.kind === 'write')) {
          const written = trace.events.slice(q.pauseAt).find((e) => e.type === 'set');
          expect(written?.type, `${id} at ${String(q.pauseAt)}`).toBe('set');
          if (written?.type === 'set') {
            // Ids are namespaced: a write answers with a value, a pointer question with an index,
            // and both are small integers. Unprefixed they collided.
            expect(q.answer, `${id} at ${String(q.pauseAt)}`).toBe(`v${String(written.value)}`);
          }
        }
      }
    }
  });

  it('asks a search something, which it could not before', () => {
    // The pages the old dispatch left silent. Named rather than counted, so the failure says
    // which page stopped being askable.
    for (const id of [
      'binary-search',
      'linear-search',
      'jump-search',
      'interpolation-search',
      'exponential-search',
      'merge-sort',
      'counting-sort',
    ]) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      expect(buildQuestions(meta.run(meta.generateInput(4))).length, id).toBeGreaterThan(0);
    }
  });

  it('keeps the catalogue-wide count from sliding back', () => {
    // 103 pages of 299 could be asked anything before this; 132 can now. The number is a floor,
    // not a target — graph and composite pages want question kinds of their own, and those 95
    // pages are the rest of the work.
    let asked = 0;
    for (const meta of registry.all) {
      if (buildQuestions(meta.run(meta.generateInput(4)), 4).length > 0) asked++;
    }
    expect(asked).toBeGreaterThanOrEqual(130);
  });
});

describe('a quiz is not guessable one kind at a time', () => {
  it('drops a kind whose own answers never vary, and keeps the ones that do', () => {
    // The whole-set test that used to do this goes quiet once there are three kinds: nine swap
    // questions all answering "keep" plus one pointer question is a mixed set by that measure,
    // and answering "keep" to everything still scores nine out of ten.
    for (const meta of registry.all) {
      const questions = buildQuestions(meta.run(meta.generateInput(4)));
      const byKind = new Map<string, string[]>();
      for (const q of questions) byKind.set(q.kind, [...(byKind.get(q.kind) ?? []), q.answer]);
      for (const [kind, answers] of byKind) {
        if (answers.length < 2) continue;
        expect(
          new Set(answers).size,
          `${meta.id}: every ${kind} question answers the same`,
        ).toBeGreaterThan(1);
      }
    }
  });

  it('still asks the searches something, with the stricter rule in place', () => {
    // The rule could be satisfied by dropping everything, which would undo the point of the work.
    for (const id of ['binary-search', 'linear-search', 'merge-sort', 'counting-sort']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      expect(buildQuestions(meta.run(meta.generateInput(4))).length, id).toBeGreaterThan(0);
    }
  });
});
