import type { SnapshotMap, Trace, TracedKind } from './trace';

export interface Choice {
  id: string;
  label: string;
}

export interface Question {
  /** Cursor value at which playback pauses to ask. */
  pauseAt: number;
  /** Cursor value that shows the answer once it is revealed. */
  revealTo: number;
  kind: 'swap' | 'visit' | 'cell' | 'slot';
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
  const candidates = [v - 1, v + 1, v - 2, v + 2, v * 2, Math.floor(v / 2), v + 3].filter(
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

/** Builds the question for `events[index]`, or null when that event is not worth asking about. */
export function questionAt(trace: Trace, index: number): Question | null {
  switch (trace.structure) {
    case 'array':
      return compareQuestion(trace as Trace<'array'>, index);
    case 'graph':
      return visitQuestion(
        trace as Trace<'graph'>,
        index,
        (s, id) => s.nodes[id]?.label ?? null,
        (s) => Object.keys(s.nodes),
      );
    case 'tree':
      return visitQuestion(
        trace as Trace<'tree'>,
        index,
        (s, id) => (s.nodes[id] ? String(s.nodes[id].value) : null),
        (s) => Object.keys(s.nodes),
      );
    case 'linked':
      return visitQuestion(
        trace as Trace<'linked'>,
        index,
        (s, id) => (s.nodes[id] ? String(s.nodes[id].value) : null),
        (s) => Object.keys(s.nodes),
      );
    case 'grid':
      return cellQuestion(trace as Trace<'grid'>, index);
    case 'hash':
      return slotQuestion(trace as Trace<'hash'>, index);
    case 'composite':
      return null;
  }
}

/**
 * Every askable question in the trace, thinned to at most `max` spread evenly. Questions never
 * overlap, and a set whose answers are all the same is dropped: guessing one label would score
 * full marks without reading anything.
 */
export function buildQuestions(trace: Trace, max = MAX_QUESTIONS): Question[] {
  const all: Question[] = [];
  for (let i = 0; i < trace.events.length; i++) {
    const q = questionAt(trace, i);
    if (!q) continue;
    const last = all[all.length - 1];
    if (last && q.pauseAt <= last.revealTo) continue;
    all.push(q);
  }
  if (all.length > 1 && new Set(all.map((q) => q.answer)).size === 1) return [];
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
