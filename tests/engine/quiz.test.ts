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

  it('thins long traces evenly, and finds the next question', () => {
    // This used to open by asserting a composite trace asks nothing, which was true of every one
    // of them and is now true of none: each panel is projected into a trace of its own and the
    // ordinary builders run against it, so heap sort asks about the array beside its tree.
    expect(buildQuestions(run('heap-sort')).length).toBeGreaterThan(0);
    const trace = run('bubble-sort', 7);
    const all = buildQuestions(trace, Infinity);
    const thinned = buildQuestions(trace, 4);
    expect(thinned).toHaveLength(Math.min(4, all.length));
    expect(nextQuestion(thinned, 0)?.pauseAt).toBe(thinned[0]?.pauseAt);
    expect(nextQuestion(thinned, trace.events.length + 1)).toBeNull();
    expect(questionAt(trace, trace.events.length)).toBeNull();
  });
});

/**
 * An event read structurally rather than by kind. The sweeps below look across every structure
 * at once — and into the panels of a composite page — where the union of event types is wide
 * enough that narrowing it says less than reading the fields does.
 */
interface LooseEvent {
  type: string;
  style?: string;
  ids?: string[];
  cells?: [number, number][];
  indices?: [number, number];
  value?: number;
}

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
    // A grid answer is named `(r, c)`, which is how a cell question has to be written down for
    // the reader. Without this the sweep below compares `(0, 1)` against `0,1` and passes by
    // never matching anything — the quiet way a catalogue-wide invariant stops invariant.
    for (const cell of h.cells ?? []) out.add(`(${String(cell[0])}, ${String(cell[1])})`);
  }
  for (const v of Object.values(s.pointers ?? {})) {
    if (Array.isArray(v) && v.length === 2) out.add(`(${String(v[0])}, ${String(v[1])})`);
  }
  for (const id of s.visited ?? []) out.add(id);
  return out;
}

/**
 * What the reader can see when the question is asked.
 *
 * A composite snapshot has no highlights of its own — its panels do — so reading it at the top
 * level finds nothing and the sweep below passes by checking nothing at all on 38 pages. The
 * panel is picked by the title the prompt names, not by merging all of them: two panels of the
 * same structure share id spaces, and a node called `n3` in the tree says nothing about the
 * array's `n3`.
 */
function shownWhenAsked(trace: Trace, prompt: string, pauseAt: number): Set<string> {
  const snapshot = pauseAt === 0 ? trace.initial : (trace.snapshots[pauseAt - 1] ?? trace.initial);
  if (trace.structure !== 'composite') return revealedIds(snapshot);
  const panels = (snapshot as { panels: { title: string; state: unknown }[] }).panels;
  const named = panels.find((p) => prompt.startsWith(`${p.title} — `));
  if (!named) throw new Error(`no panel named in: ${prompt}`);
  return revealedIds(named.state);
}

describe('review follow-ups', () => {
  it('never asks a question whose answer is already pointed at or highlighted on screen', () => {
    for (const meta of registry.all) {
      for (const seed of [1, 3, 7]) {
        const trace = meta.run(meta.generateInput(seed));
        for (const q of buildQuestions(trace)) {
          if (q.kind === 'swap' || q.kind === 'cell') continue;
          expect(
            shownWhenAsked(trace, q.prompt, q.pauseAt),
            `${meta.id} seed ${seed} at ${q.pauseAt}`,
          ).not.toContain(q.answer);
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
    // 103 pages of 299 could be asked anything before the pointer and write kinds, 132 after
    // them, 188 with the two "what does it look at next" kinds, and 204 once each panel of a
    // composite page became a trace the builders could read. The number is a floor, not a
    // target: the 111 still unasked are the 38 composite pages, whose panels wrap other
    // structures and which no question reaches inside yet, and pages that neither write nor mark
    // a single thing the reader could be asked to predict — a page that highlights a pair is
    // asking about the pair, and that is a question of its own.
    let asked = 0;
    for (const meta of registry.all) {
      if (buildQuestions(meta.run(meta.generateInput(4)), 4).length > 0) asked++;
    }
    expect(asked).toBeGreaterThanOrEqual(200);
  });
});

/**
 * The question the node and grid pages are actually about.
 *
 * `visit` was the only event the node structures were ever asked about, and 91 of them never
 * call it — a B-tree insert, an AVL rotation, a splay, a Huffman build are not traversals, so
 * they say what they are doing with `highlightNode` and were asked nothing at all. The grid twin
 * is a page that reads a table rather than filling one: `cellQuestion` needs a `setCell`, and a
 * search, a sieve or a word hunt never writes the cell it is looking at.
 */
describe('the questions a page that never visits can still be asked', () => {
  /** Styles that mean "this is the one in hand", mirrored from the engine on purpose. */
  const IN_HAND = new Set(['active', 'compare', 'swap', 'found']);

  it('answers a mark question with the node actually worked on next', () => {
    for (const id of ['bst-search', 'b-tree', 'red-black-tree', 'huffman-tree', 'floyd-cycle']) {
      const trace = run(id);
      const asked = buildQuestions(trace).filter((q) => q.kind === 'mark');
      expect(asked.length, `${id} asks a mark question`).toBeGreaterThan(0);
      for (const q of asked) {
        // Read forward from the pause point for the next single node taken in hand: that node,
        // and nothing else, is the answer a reader watching the animation would see.
        const next = trace.events
          .slice(q.pauseAt)
          .find((e) => e.type === 'highlightNode' && IN_HAND.has(e.style) && e.ids.length === 1) as
          { ids: string[] } | undefined;
        expect(next?.ids[0], `${id} at ${String(q.pauseAt)}`).toBe(q.answer);
        expect(q.choices.map((c) => c.id)).toContain(q.answer);
        expect(new Set(q.choices.map((c) => c.label)).size).toBe(q.choices.length);
      }
    }
  });

  it('answers a cell-mark question with the cell actually looked at next', () => {
    for (const id of ['word-search', 'sudoku-solver', 'sieve-eratosthenes', 'bitmask-subsets']) {
      const trace = run(id);
      const asked = buildQuestions(trace).filter((q) => q.kind === 'cellMark');
      expect(asked.length, `${id} asks a cell-mark question`).toBeGreaterThan(0);
      for (const q of asked) {
        const next = trace.events
          .slice(q.pauseAt)
          .find(
            (e) => e.type === 'highlightCell' && IN_HAND.has(e.style) && e.cells.length === 1,
          ) as { cells: [number, number][] } | undefined;
        const cell = next?.cells[0];
        expect(cell, `${id} at ${String(q.pauseAt)}`).toBeDefined();
        expect(`(${String(cell?.[0])}, ${String(cell?.[1])})`, id).toBe(q.answer);
      }
    }
  });

  it('never asks about a step with something else taken in hand first', () => {
    // Catalogue-wide, because the failure is not visible on the pages one would pick by hand: a
    // pause point rewinds past the announcement that would give the answer away, and that rewind
    // can cross a highlight of something else — so a reader asked to predict what is looked at
    // next watches a different cell light up first and is marked wrong for being right. Found on
    // `lis-quadratic`, which compares two cells at a time.
    for (const meta of registry.all) {
      for (const seed of [1, 4]) {
        const trace = meta.run(meta.generateInput(seed));
        for (const q of buildQuestions(trace)) {
          if (q.kind !== 'mark' && q.kind !== 'cellMark') continue;
          // A composite page keeps its real events inside `panels`, one batch per step, so the
          // sweep has to look in there or it silently checks nothing at all on 38 pages.
          const flat = trace.events
            .slice(q.pauseAt)
            .flatMap((e): LooseEvent[] =>
              e.type === 'panels'
                ? e.events.map((inner) => inner.event as LooseEvent)
                : [e as LooseEvent],
            );
          const next = flat.find((e) => {
            if (!IN_HAND.has(e.style ?? '')) return false;
            if (e.type === 'highlightNode') return e.ids?.length === 1;
            return e.type === 'highlightCell' && e.cells?.length === 1;
          });
          const cell = next?.cells?.[0];
          const answered =
            next?.type === 'highlightNode'
              ? next.ids?.[0]
              : cell
                ? `(${String(cell[0])}, ${String(cell[1])})`
                : undefined;
          expect(answered, `${meta.id} seed ${String(seed)} at ${String(q.pauseAt)}`).toBe(
            q.answer,
          );
        }
      }
    }
  });

  it('asks the tree and grid families something, which they could not be asked before', () => {
    // Whole families had no quiz at all: every balanced tree, every multiway tree, the sieves,
    // the backtracking grids. A page from each, so a regression says which family went quiet.
    for (const id of ['avl-insert', 'two-three-tree', 'segment-tree', 'sudoku-solver']) {
      expect(buildQuestions(run(id)).length, id).toBeGreaterThan(0);
    }
  });
});

/**
 * Composite pages, which had no quiz at all.
 *
 * A composite trace is a batch of other structures' events — bucket sort is an array beside a
 * grid, a heap is an array beside a tree — and the dispatch returned null for the lot, so 38
 * pages were unasked however good the question would have been. Each panel is projected into a
 * trace of its own now and the ordinary builders run against it, which is why these tests check
 * the answer against the *panel* the prompt names rather than against the composite step.
 */
describe('the panels of a composite page', () => {
  /** Inner events belonging to one panel, in order, from `pauseAt` onwards. */
  function panelEvents(trace: Trace, title: string, from: number): LooseEvent[] {
    const panels = (trace.initial as { panels: { name: string; title: string }[] }).panels;
    const panel = panels.find((p) => p.title === title);
    if (!panel) throw new Error(`no panel titled ${title}`);
    return trace.events
      .slice(from)
      .flatMap((e) => (e.type === 'panels' ? e.events : []))
      .filter((e) => e.name === panel.name)
      .map((e) => e.event as LooseEvent);
  }

  /** The panel title a prompt names, which is how a reader knows which half to look at. */
  function titleOf(trace: Trace, prompt: string): string {
    const panels = (trace.initial as { panels: { title: string }[] }).panels;
    const named = panels.find((p) => prompt.startsWith(`${p.title} — `));
    if (!named) throw new Error(`no panel named in: ${prompt}`);
    return named.title;
  }

  it('names the panel it is asking about', () => {
    // Two panels are often the same structure — two arrays, two grids — so "what goes into cell
    // (2, 1)?" has two answers on the page unless the question says which half it means.
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(4));
      if (trace.structure !== 'composite') continue;
      for (const q of buildQuestions(trace)) {
        expect(() => titleOf(trace, q.prompt), `${meta.id}: ${q.prompt}`).not.toThrow();
      }
    }
  });

  it('answers a composite question from what that panel does next', () => {
    // Heap insert asks about the array beside the tree; bucket sort about the grid beside it.
    const heap = run('heap-insert');
    const swaps = buildQuestions(heap).filter((q) => q.kind === 'swap');
    expect(swaps.length, 'heap-insert asks about its array').toBeGreaterThan(0);
    for (const q of swaps) {
      const pair = /a\[(\d+)\] = \d+ and a\[(\d+)\]/.exec(q.prompt);
      const [x, y] = [Number(pair?.[1]), Number(pair?.[2])];
      let actually = 'keep';
      for (const e of panelEvents(heap, titleOf(heap, q.prompt), q.pauseAt)) {
        if (e.type === 'compare') break;
        if (e.type === 'swap' && e.indices) {
          const [a, b] = e.indices;
          actually = (a === x && b === y) || (a === y && b === x) ? 'swap' : 'other';
          break;
        }
      }
      expect(actually, `heap-insert at ${String(q.pauseAt)}`).toBe(q.answer);
    }

    const bucket = run('bucket-sort');
    const cells = buildQuestions(bucket).filter((q) => q.kind === 'cell');
    expect(cells.length, 'bucket-sort asks about its buckets').toBeGreaterThan(0);
    for (const q of cells) {
      const written = panelEvents(bucket, titleOf(bucket, q.prompt), q.pauseAt).find(
        (e) => e.type === 'setCell',
      );
      expect(String(written?.value), `bucket-sort at ${String(q.pauseAt)}`).toBe(q.answer);
    }
  });

  it('keeps the composite pages that can be asked something from sliding back', () => {
    // 0 of 38 before this; 20 after. The rest move more than one thing per step in the panel
    // being asked about, which leaves no in-between state to ask about.
    let asked = 0;
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(4));
      if (trace.structure === 'composite' && buildQuestions(trace).length > 0) asked++;
    }
    expect(asked).toBeGreaterThanOrEqual(18);
  });

  it('never asks before the page has moved', () => {
    // Nothing has happened at cursor 0, so there is no next step to predict: whatever a reader
    // answers there, they answer from the starting picture alone. 64 questions across the
    // catalogue were being asked that way, composite and not.
    for (const meta of registry.all) {
      for (const q of buildQuestions(meta.run(meta.generateInput(4)))) {
        expect(q.pauseAt, `${meta.id}: ${q.prompt}`).toBeGreaterThanOrEqual(1);
      }
    }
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
