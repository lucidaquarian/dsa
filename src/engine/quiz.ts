import type {
  CellRef,
  HighlightStyle,
  Panel,
  SnapshotMap,
  Trace,
  TraceEvent,
  TracedKind,
} from './trace';

export interface Choice {
  id: string;
  label: string;
}

export interface Question {
  /** Cursor value at which playback pauses to ask. */
  pauseAt: number;
  /** Cursor value that shows the answer once it is revealed. */
  revealTo: number;
  kind: 'swap' | 'visit' | 'cell' | 'slot' | 'pointer' | 'write' | 'mark' | 'cellMark';
  prompt: string;
  choices: Choice[];
  answer: string;
  /** Narration of the revealing step, shown after answering. */
  explanation: string;
}

/** At most this many questions per trace, spread evenly over the candidates. */
export const MAX_QUESTIONS = 10;

/**
 * Events that only present state (pointers, highlights, narration) rather than change it. A
 * question pauses before the run of these that announces its own answer.
 */
const PRESENTATION = new Set([
  'compare',
  'highlight',
  'highlightNode',
  'highlightEdge',
  'highlightCell',
  'highlightSlot',
  'highlightEntry',
  'highlightWindow',
  'pointer',
  'range',
  'note',
  'auxiliary',
  'aux',
  'probe',
  'dependency',
  'window',
  'markSorted',
  'setNodeMeta',
  'clear',
]);

/** How far back a pause point may move to get ahead of the announcement. */
const MAX_REWIND = 4;

const snapshotAt = <K extends TracedKind>(trace: Trace<K>, cursor: number): SnapshotMap[K] =>
  cursor === 0 ? trace.initial : (trace.snapshots[cursor - 1] ?? trace.initial);

const messageFrom = <K extends TracedKind>(trace: Trace<K>, index: number): string => {
  for (let i = index; i < trace.events.length && i <= index + 3; i++) {
    const m = trace.events[i]?.message;
    if (m !== undefined) return m;
  }
  return '';
};

/**
 * Cursor just before the presentation run that leads into `index`. Algorithms point at and narrate
 * the node, slot, or cell they are about to touch, so pausing at `index` would show the answer;
 * this rewinds past that announcement (the first narrated presentation event included).
 */
function pauseBefore(trace: Trace, index: number): number {
  let k = index;
  for (let steps = 0; steps < MAX_REWIND && k > 0; steps++) {
    const prev = trace.events[k - 1];
    if (!prev || !PRESENTATION.has(prev.type)) break;
    k--;
    if (prev.message !== undefined) break;
  }
  return k;
}

/** Deterministic pick of up to `count` items from `pool`, spread through it. */
function pick<T>(pool: T[], count: number, seed: number): T[] {
  if (pool.length <= count) return pool;
  const out: T[] = [];
  const step = Math.max(1, Math.floor(pool.length / count));
  for (let k = 0; k < count; k++) out.push(pool[(seed + k * step) % pool.length] as T);
  return out;
}

function shuffleStable<T>(items: T[], seed: number): T[] {
  // Rotate rather than shuffle: deterministic, and enough to move the answer around.
  const r = seed % Math.max(1, items.length);
  return [...items.slice(r), ...items.slice(0, r)];
}

const touchesIndex = (event: { type: string; index?: number }, i: number, j: number): boolean =>
  event.type === 'set' && (event.index === i || event.index === j);

/**
 * "Will these two be swapped?" Only asked when the answer is unambiguous: the next change to the
 * array is either a swap of exactly this pair, or no change to either element before the next
 * comparison. Traces that shift with `set` (insertion by copy, merge) are left alone, as are
 * character arrays.
 */
function compareQuestion(trace: Trace<'array'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'compare') return null;
  const [i, j] = ev.indices;
  if (i === j) return null;
  const before = snapshotAt(trace, index);
  if (before.mode !== 'bars') return null;
  const a = before.elements[i]?.value;
  const b = before.elements[j]?.value;
  if (a === undefined || b === undefined) return null;
  let swapped = false;
  let reveal = index + 1;
  for (let k = index + 1; k < trace.events.length; k++) {
    const next = trace.events[k];
    if (!next) break;
    if (next.type === 'compare' || next.type === 'markSorted') {
      reveal = Math.max(index + 1, k);
      break;
    }
    if (next.type === 'swap') {
      const [x, y] = next.indices;
      const exact = (x === i && y === j) || (x === j && y === i);
      if (!exact) return null;
      swapped = true;
      reveal = k + 1;
      break;
    }
    if (next.type === 'set' || next.type === 'append' || next.type === 'removeLast') {
      if (touchesIndex(next, i, j) || next.type !== 'set') return null;
      return null;
    }
    reveal = k + 1;
  }
  const pauseAt = index + 1;
  return {
    pauseAt,
    // Always at least one step of movement, or continuing would leave the gate where it is.
    revealTo: Math.max(pauseAt + 1, reveal),
    kind: 'swap',
    prompt: `a[${i}] = ${a} and a[${j}] = ${b} were just compared. What happens next?`,
    choices: [
      { id: 'swap', label: 'They are swapped' },
      { id: 'keep', label: 'They stay where they are' },
    ],
    answer: swapped ? 'swap' : 'keep',
    explanation: messageFrom(trace, index + 1),
  };
}

/** True when the snapshot already points at, highlights, or has visited `id`. */
function nodeRevealed(
  s: { pointers: Record<string, string>; highlights: { ids: string[] }[]; visited: string[] },
  id: string,
): boolean {
  return (
    Object.values(s.pointers).includes(id) ||
    s.highlights.some((h) => h.ids.includes(id)) ||
    s.visited.includes(id)
  );
}

function visitQuestion<K extends 'graph' | 'tree' | 'linked'>(
  trace: Trace<K>,
  index: number,
  labelOf: (s: SnapshotMap[K], id: string) => string | null,
  idsOf: (s: SnapshotMap[K]) => string[],
): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'visit') return null;
  const pauseAt = pauseBefore(trace, index);
  const shown = snapshotAt(trace, pauseAt);
  if (nodeRevealed(shown, ev.id)) return null;
  const correct = labelOf(shown, ev.id);
  if (correct === null) return null;
  const visited = new Set(shown.visited);
  const others = idsOf(shown).filter((id) => id !== ev.id);
  const unvisited = others.filter((id) => !visited.has(id));
  const pool = unvisited.length >= 3 ? unvisited : others;
  const distractors = pick(pool, 3, index)
    .map((id) => ({ id, label: labelOf(shown, id) ?? id }))
    .filter((c, k, arr) => c.label !== correct && arr.findIndex((d) => d.label === c.label) === k);
  if (distractors.length < 2) return null;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'visit',
    prompt: 'Which node is visited next?',
    choices: shuffleStable([{ id: ev.id, label: correct }, ...distractors], index),
    answer: ev.id,
    explanation: messageFrom(trace, pauseAt),
  };
}

function cellQuestion(trace: Trace<'grid'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'setCell' || typeof ev.value !== 'number') return null;
  const pauseAt = pauseBefore(trace, index);
  const shown = snapshotAt(trace, pauseAt);
  const target: [number, number] = [ev.row, ev.col];
  const pointed = Object.values(shown.pointers).some(
    ([r, c]) => r === target[0] && c === target[1],
  );
  if (pointed) return null;
  if (shown.cells[ev.row]?.[ev.col] === ev.value) return null;
  const v = ev.value;
  // Distractors are other values the page is actually working with, before arithmetic neighbours.
  //
  // A table being *computed* is well served by v±1: a reader who worked the recurrence out gets
  // it, one who guessed does not. A table being *filled with values from somewhere else* is not.
  // Bucket sort, asked "what goes into cell (0, 0)?", offered 20, 21, 22 and 23 for an answer of
  // 22 — every one of them a value that could plausibly be in that bucket, which makes it a
  // coin toss rather than a question about distribution. Values already on the board are the
  // honest alternatives there, and are no worse on a computed table.
  const onBoard: number[] = [];
  for (const row of shown.cells) {
    for (const cell of row) if (typeof cell === 'number' && cell !== v) onBoard.push(cell);
  }
  const near = [v - 1, v + 1, v - 2, v + 2, v * 2, Math.floor(v / 2), v + 3];
  const candidates = [...onBoard.reverse(), ...near].filter(
    (x) => x !== v && x >= 0 && Number.isFinite(x),
  );
  const distractors = [...new Set(candidates)].slice(0, 3);
  if (distractors.length < 2) return null;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'cell',
    prompt: `What value goes into cell (${ev.row}, ${ev.col})?`,
    choices: shuffleStable(
      [v, ...distractors].map((x) => ({ id: String(x), label: String(x) })),
      index,
    ),
    answer: String(v),
    explanation: messageFrom(trace, pauseAt),
  };
}

function slotQuestion(trace: Trace<'hash'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'insert') return null;
  const pauseAt = pauseBefore(trace, index);
  const shown = snapshotAt(trace, pauseAt);
  const revealed =
    Object.values(shown.pointers).includes(ev.slot) ||
    shown.highlights.some((h) => h.slots.includes(ev.slot));
  if (revealed) return null;
  const others = Array.from({ length: shown.capacity }, (_, s) => s).filter((s) => s !== ev.slot);
  const distractors = pick(others, 3, index);
  if (distractors.length < 2) return null;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'slot',
    prompt: `Which slot receives key ${ev.key}?`,
    choices: shuffleStable(
      [ev.slot, ...distractors].map((s) => ({ id: String(s), label: `slot ${s}` })),
      index,
    ),
    answer: String(ev.slot),
    explanation: messageFrom(trace, pauseAt),
  };
}

/**
 * Which node the algorithm looks at next.
 *
 * `visit` is the only thing the node structures were ever asked about, and 91 of them never call
 * it: a B-tree, an AVL rotation, a trie insert, a graph colouring all say what they are doing
 * with `highlightNode`, because they are not traversals — nothing is "visited", a node is worked
 * on. So the question those pages are actually about went unasked, and the whole family had no
 * quiz at all.
 *
 * Only the styles that mean "this is the one in hand" count: `sorted`, `visited` and `muted` mark
 * what is already settled, and asking about those is asking a reader to predict bookkeeping.
 */
const IN_HAND = new Set<HighlightStyle>(['active', 'compare', 'swap', 'found']);

/**
 * True when something else is taken in hand between the pause and the step being asked about.
 *
 * The pause point rewinds past the announcement that would give the answer away, and that rewind
 * can cross another highlight — so the reader, told to predict what is looked at next, would
 * watch a *different* node light up first and be marked wrong for being right. Found by checking
 * each answer against the trace rather than against the question that produced it.
 */
function marksSomethingElse(
  trace: Trace,
  from: number,
  to: number,
  isTarget: (event: TraceEvent<TracedKind>) => boolean,
): boolean {
  for (let k = from; k < to; k++) {
    const e = trace.events[k];
    if (!e) continue;
    if ((e.type === 'highlightNode' || e.type === 'highlightCell') && IN_HAND.has(e.style)) {
      // Marking the same thing again is the announcement, not a different answer.
      if (!isTarget(e)) return true;
    }
  }
  return false;
}

function markQuestion<K extends 'graph' | 'tree' | 'linked'>(
  trace: Trace<K>,
  index: number,
  labelOf: (s: SnapshotMap[K], id: string) => string | null,
  idsOf: (s: SnapshotMap[K]) => string[],
): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'highlightNode' || !IN_HAND.has(ev.style)) return null;
  // One node, or the question has more than one answer.
  if (ev.ids.length !== 1) return null;
  const id = ev.ids[0];
  if (id === undefined) return null;
  const pauseAt = pauseBefore(trace, index);
  const sameNode = (e: TraceEvent<TracedKind>): boolean =>
    e.type === 'highlightNode' && e.ids.length === 1 && e.ids[0] === id;
  if (marksSomethingElse(trace, pauseAt, index, sameNode)) return null;
  const shown = snapshotAt(trace, pauseAt);
  if (nodeRevealed(shown, id)) return null;
  const correct = labelOf(shown, id);
  if (correct === null) return null;
  // A node the picture already marks is not a question, and neither is one the reader cannot see
  // yet: both are how a "predict the next step" quiz turns into a guess.
  const marked = new Set<string>(Object.values(shown.pointers));
  for (const h of shown.highlights) for (const other of h.ids) marked.add(other);
  const others = idsOf(shown).filter((other) => other !== id && !marked.has(other));
  const distractors = pick(others, 3, index)
    .map((other) => ({ id: other, label: labelOf(shown, other) ?? other }))
    .filter((c, k, arr) => c.label !== correct && arr.findIndex((d) => d.label === c.label) === k);
  if (distractors.length < 2) return null;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'mark',
    prompt: 'Which node does it work on next?',
    choices: shuffleStable([{ id, label: correct }, ...distractors], index),
    answer: id,
    explanation: messageFrom(trace, pauseAt),
  };
}

/**
 * Which cell the algorithm looks at next.
 *
 * The grid twin of the above, and it exists for the same reason: `setCell` is what `cellQuestion`
 * asks about, and a page that reads a table rather than filling one — a spiral walk, a matrix
 * search, a flood fill's frontier — never writes a cell it could be asked to predict.
 */
function cellMarkQuestion(trace: Trace<'grid'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'highlightCell' || !IN_HAND.has(ev.style)) return null;
  if (ev.cells.length !== 1) return null;
  const target = ev.cells[0];
  if (target === undefined) return null;
  const pauseAt = pauseBefore(trace, index);
  const sameCell = (e: TraceEvent<TracedKind>): boolean =>
    e.type === 'highlightCell' &&
    e.cells.length === 1 &&
    e.cells[0]?.[0] === target[0] &&
    e.cells[0]?.[1] === target[1];
  if (marksSomethingElse(trace, pauseAt, index, sameCell)) return null;
  const shown = snapshotAt(trace, pauseAt);
  if (shown.rows < 2 || shown.cols < 2) return null;
  const same = (a: CellRef, b: CellRef): boolean => a[0] === b[0] && a[1] === b[1];
  const marked: CellRef[] = [...Object.values(shown.pointers)];
  for (const h of shown.highlights) marked.push(...h.cells);
  marked.push(...shown.path);
  if (marked.some((c) => same(c, target))) return null;
  const every: CellRef[] = [];
  for (let r = 0; r < shown.rows; r++) {
    for (let c = 0; c < shown.cols; c++) {
      const cell: CellRef = [r, c];
      if (same(cell, target) || marked.some((m) => same(m, cell))) continue;
      every.push(cell);
    }
  }
  const distractors = pick(every, 3, index);
  if (distractors.length < 2) return null;
  const name = ([r, c]: CellRef): string => `(${String(r)}, ${String(c)})`;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'cellMark',
    prompt: 'Which cell does it look at next?',
    choices: shuffleStable(
      [target, ...distractors].map((cell) => ({ id: name(cell), label: name(cell) })),
      index,
    ),
    answer: name(target),
    explanation: messageFrom(trace, pauseAt),
  };
}

/** Builds the question for `events[index]`, or null when that event is not worth asking about. */
/**
 * Where a named pointer lands next.
 *
 * Two thirds of the catalogue had no quiz, and the reason was one line further down: a set of
 * questions whose answers are all the same is dropped, because guessing one label would score
 * full marks without reading anything. On a search nothing ever swaps, so every comparison
 * question answered "they stay where they are" and the whole set went. That guard is right. What
 * was missing was a question with more than one answer on a page that does not swap — and for a
 * search, a scan or a sliding window, the question the page is actually about is where the
 * pointer goes.
 */
function pointerQuestion(trace: Trace<'array'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'pointer' || ev.index === null) return null;
  const pauseAt = pauseBefore(trace, index);
  const before = snapshotAt(trace, pauseAt);
  if (before.mode !== 'bars') return null;
  const n = before.elements.length;
  if (n < 4) return null;
  const from = before.pointers[ev.name];
  // Only a pointer that is already on screen and actually moves: "where does a pointer you have
  // not seen go" is a guess, and a pointer that stays put is not a question.
  if (from === undefined || from === ev.index) return null;
  const target = ev.index;
  if (target < 0 || target >= n) return null;
  // Not an index the picture already marks. A page that moves `j` to where `min` is standing has
  // put the answer on screen, and the catalogue-wide invariant about exactly that is what caught
  // this on selection sort.
  const marked = new Set<number>(Object.values(before.pointers));
  for (const h of before.highlights) for (const i of h.indices) marked.add(i);
  if (marked.has(target)) return null;
  // Distractors are the moves the algorithm might plausibly have made: one step on, the far end,
  // the midpoint of what is left. Spread through the array so they are never adjacent noise.
  const candidates = [
    from + 1,
    from - 1,
    Math.floor((from + n - 1) / 2),
    Math.floor(from / 2),
    n - 1,
    0,
  ];
  const distractors: number[] = [];
  for (const c of candidates) {
    if (c < 0 || c >= n || c === target || distractors.includes(c)) continue;
    distractors.push(c);
    if (distractors.length === 3) break;
  }
  if (distractors.length < 2) return null;
  const label = (i: number) => `${ev.name} = ${String(i)}`;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'pointer',
    prompt: `\`${ev.name}\` is at ${String(from)}. Where does it go next?`,
    choices: shuffleStable(
      [
        { id: String(target), label: label(target) },
        ...distractors.map((d) => ({ id: String(d), label: label(d) })),
      ],
      index,
    ),
    answer: String(target),
    explanation: messageFrom(trace, index),
  };
}

/**
 * What value is written into a cell next.
 *
 * The other half of the pages with no quiz: a merge, a counting pass or a bucket distribution
 * never swaps, it writes. `compareQuestion` gives up the moment it meets a `set`, which is
 * correct for it — the pair it asked about is no longer the pair that moves — and leaves the
 * whole family unasked.
 */
function writeQuestion(trace: Trace<'array'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'set') return null;
  const pauseAt = pauseBefore(trace, index);
  const before = snapshotAt(trace, pauseAt);
  if (before.mode !== 'bars') return null;
  const target = ev.value;
  const current = before.elements[ev.index]?.value;
  // A write of what is already there teaches nothing, and neither does one whose answer is on
  // screen as the only candidate.
  if (current === target) return null;
  const marked = new Set<number>(Object.values(before.pointers));
  for (const h of before.highlights) for (const i of h.indices) marked.add(i);
  if (marked.has(ev.index)) return null;
  const pool = before.elements.map((e) => e.value).filter((v) => v !== target);
  if (pool.length < 3) return null;
  const distractors: number[] = [];
  for (const v of pick(pool, 6, index)) {
    if (!distractors.includes(v)) distractors.push(v);
    if (distractors.length === 3) break;
  }
  if (distractors.length < 2) return null;
  // The id says which namespace the answer is in. A write answers with a *value* and a pointer
  // question with an *index*, and both are small integers — unprefixed, the catalogue-wide check
  // that no answer is already on screen read a written value of 1 as index 1 and objected to a
  // question that revealed nothing.
  const id = (v: number) => `v${String(v)}`;
  return {
    pauseAt,
    revealTo: index + 1,
    kind: 'write',
    prompt: `What value is written into a[${String(ev.index)}] next?`,
    choices: shuffleStable(
      [
        { id: id(target), label: String(target) },
        ...distractors.map((d) => ({ id: id(d), label: String(d) })),
      ],
      index,
    ),
    answer: id(target),
    explanation: messageFrom(trace, index),
  };
}

export function questionAt(trace: Trace, index: number): Question | null {
  switch (trace.structure) {
    case 'array': {
      const array = trace as Trace<'array'>;
      return (
        compareQuestion(array, index) ??
        writeQuestion(array, index) ??
        pointerQuestion(array, index)
      );
    }
    case 'graph': {
      const graph = trace as Trace<'graph'>;
      const label = (s: SnapshotMap['graph'], id: string): string | null =>
        s.nodes[id]?.label ?? null;
      const ids = (s: SnapshotMap['graph']): string[] => Object.keys(s.nodes);
      return visitQuestion(graph, index, label, ids) ?? markQuestion(graph, index, label, ids);
    }
    case 'tree': {
      const tree = trace as Trace<'tree'>;
      const label = (s: SnapshotMap['tree'], id: string): string | null =>
        s.nodes[id] ? String(s.nodes[id].value) : null;
      const ids = (s: SnapshotMap['tree']): string[] => Object.keys(s.nodes);
      return visitQuestion(tree, index, label, ids) ?? markQuestion(tree, index, label, ids);
    }
    case 'linked': {
      const linked = trace as Trace<'linked'>;
      const label = (s: SnapshotMap['linked'], id: string): string | null =>
        s.nodes[id] ? String(s.nodes[id].value) : null;
      const ids = (s: SnapshotMap['linked']): string[] => Object.keys(s.nodes);
      return visitQuestion(linked, index, label, ids) ?? markQuestion(linked, index, label, ids);
    }
    case 'grid': {
      const grid = trace as Trace<'grid'>;
      return cellQuestion(grid, index) ?? cellMarkQuestion(grid, index);
    }
    case 'hash':
      return slotQuestion(trace as Trace<'hash'>, index);
    case 'composite':
      return null;
  }
}

/**
 * The panels a composite page is made of, asked about one at a time.
 *
 * A composite trace is a batch of other structures' events — bucket sort is an array beside a
 * grid, a heap is an array beside a tree — and `questionAt` returned null for the lot, so 38
 * pages had no quiz however good the question would have been. The structures inside are
 * exactly the ones every other kind of question already understands; what was missing was a way
 * to hand one of them to those builders.
 *
 * So each panel is projected into a trace of its own — its inner events, and the panel's state
 * after each step, both of which the composite trace already records — and the ordinary builders
 * run against that. The cursors come back in panel space and are mapped to composite ones, so
 * playback still pauses where the reader is.
 */
interface Projection<K extends TracedKind> {
  trace: Trace<K>;
  /** Composite event index each projected event came from. */
  at: number[];
  title: string;
}

function projectPanel<K extends TracedKind>(
  trace: Trace<'composite'>,
  name: string,
): Projection<K> | null {
  const panelAt = (snapshot: SnapshotMap['composite']): Panel | undefined =>
    snapshot.panels.find((p) => p.name === name);
  const first = panelAt(trace.initial);
  if (!first) return null;
  const events: TraceEvent<K>[] = [];
  const snapshots: SnapshotMap[K][] = [];
  const at: number[] = [];
  for (let i = 0; i < trace.events.length; i++) {
    const step = trace.events[i];
    if (step?.type !== 'panels') continue;
    const mine = step.events.filter((e) => e.name === name);
    if (mine.length === 0) continue;
    const state = panelAt(trace.snapshots[i] ?? trace.initial)?.state;
    if (state === undefined) continue;
    // A step that moves this panel more than once has only one snapshot to show for it, so the
    // in-between states do not exist to ask about. It becomes an opaque step: the builders read
    // it as presentation and decline rather than guess what happened inside it.
    const only = mine.length === 1 ? mine[0]?.event : undefined;
    const event = (only ?? { type: 'note', text: '' }) as TraceEvent<K>;
    events.push({ ...event, message: step.message, line: step.line });
    snapshots.push(state as SnapshotMap[K]);
    at.push(i);
  }
  if (events.length === 0) return null;
  return {
    trace: {
      structure: first.kind as K,
      initial: first.state as SnapshotMap[K],
      events,
      snapshots,
    },
    at,
    title: first.title,
  };
}

/** Panel cursor to composite cursor: after projected event k is after the composite step it came from. */
const compositeCursor = (at: number[], cursor: number): number =>
  cursor === 0 ? 0 : (at[cursor - 1] ?? 0) + 1;

function compositeQuestions(trace: Trace<'composite'>): Question[] {
  const out: Question[] = [];
  for (const panel of trace.initial.panels) {
    const projection = projectPanel(trace, panel.name);
    if (!projection) continue;
    const { trace: inner, at, title } = projection;
    for (let i = 0; i < inner.events.length; i++) {
      const q = questionAt(inner, i);
      if (!q) continue;
      out.push({
        ...q,
        pauseAt: compositeCursor(at, q.pauseAt),
        revealTo: compositeCursor(at, q.revealTo),
        // Which panel is being asked about: two of them are often the same structure, and
        // "what goes into cell (2, 1)?" has two answers on a page with two grids.
        prompt: `${title} — ${q.prompt}`,
      });
    }
  }
  return out.sort((a, b) => a.pauseAt - b.pauseAt);
}

/**
 * Every askable question in the trace, thinned to at most `max` spread evenly. Questions never
 * overlap, and a kind whose answers are all the same is dropped: guessing one label would score
 * full marks on it without reading anything.
 */
export function buildQuestions(trace: Trace, max = MAX_QUESTIONS): Question[] {
  const candidates: Question[] = [];
  const asked =
    trace.structure === 'composite'
      ? compositeQuestions(trace as Trace<'composite'>)
      : trace.events.map((_, i) => questionAt(trace, i));
  for (const q of asked) {
    // Nothing has happened at cursor 0, so there is no next step to predict: whatever the reader
    // answers there, they are answering from the starting picture alone. 64 questions across the
    // catalogue were being asked before the page had moved.
    if (!q || q.pauseAt < 1) continue;
    const last = candidates[candidates.length - 1];
    if (last && q.pauseAt <= last.revealTo) continue;
    candidates.push(q);
  }
  // Guessability is judged per kind, not over the whole set.
  //
  // It used to be over the whole set, which was right while there was one kind: a search asked
  // nothing but "do they swap?", every answer was "keep", and the set was dropped. With three
  // kinds the same test goes quiet — nine swap questions all answering "keep" plus one pointer
  // question is a mixed set by that measure, and a learner who answers "keep" to everything still
  // scores nine out of ten. A kind whose own answers never vary is dropped on its own.
  const byKind = new Map<Question['kind'], Question[]>();
  for (const q of candidates) byKind.set(q.kind, [...(byKind.get(q.kind) ?? []), q]);
  const all = candidates.filter((q) => {
    const siblings = byKind.get(q.kind) ?? [];
    return siblings.length < 2 || new Set(siblings.map((s) => s.answer)).size > 1;
  });
  if (all.length === 0) return [];
  if (all.length <= max) return all;
  // Take from each answer group in turn so the kept subset stays as mixed as the candidates.
  const groups = new Map<string, Question[]>();
  for (const q of all) groups.set(q.answer, [...(groups.get(q.answer) ?? []), q]);
  const lists = [...groups.values()];
  const out: Question[] = [];
  for (let round = 0; out.length < max; round++) {
    let took = false;
    for (const list of lists) {
      const q = list[Math.floor((round * list.length) / Math.ceil(max / lists.length))];
      if (q && !out.includes(q)) {
        out.push(q);
        took = true;
        if (out.length === max) break;
      }
    }
    if (!took) break;
  }
  return out.sort((x, y) => x.pauseAt - y.pauseAt);
}

/** The first question whose pause point is at or after the cursor. */
export function nextQuestion(questions: readonly Question[], cursor: number): Question | null {
  return questions.find((q) => q.pauseAt >= cursor) ?? null;
}
