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

const snapshotBefore = <K extends TracedKind>(trace: Trace<K>, index: number): SnapshotMap[K] =>
  index === 0 ? trace.initial : (trace.snapshots[index - 1] ?? trace.initial);

const messageFrom = <K extends TracedKind>(trace: Trace<K>, index: number): string => {
  for (let i = index; i < trace.events.length && i <= index + 3; i++) {
    const m = trace.events[i]?.message;
    if (m !== undefined) return m;
  }
  return '';
};

/** Deterministic pick of up to `count` distractors from `pool`, spread through it. */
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

function compareQuestion(trace: Trace<'array'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'compare') return null;
  const [i, j] = ev.indices;
  if (i === j) return null;
  const before = snapshotBefore(trace, index);
  const a = before.elements[i]?.value;
  const b = before.elements[j]?.value;
  if (a === undefined || b === undefined) return null;
  // Look ahead to the next structural event: a swap of this pair means "swap".
  let swapped = false;
  let reveal = index + 1;
  for (let k = index + 1; k < trace.events.length; k++) {
    const next = trace.events[k];
    if (!next) break;
    if (next.type === 'swap') {
      const [x, y] = next.indices;
      swapped = (x === i && y === j) || (x === j && y === i);
      reveal = k + 1;
      break;
    }
    if (next.type === 'compare' || next.type === 'set' || next.type === 'markSorted') {
      reveal = k;
      break;
    }
    reveal = k + 1;
  }
  return {
    pauseAt: index + 1,
    revealTo: Math.max(index + 1, reveal),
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

function visitQuestion<K extends 'graph' | 'tree' | 'linked'>(
  trace: Trace<K>,
  index: number,
  labelOf: (s: SnapshotMap[K], id: string) => string | null,
  idsOf: (s: SnapshotMap[K]) => string[],
): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'visit') return null;
  const before = snapshotBefore(trace, index);
  const correct = labelOf(before, ev.id);
  if (correct === null) return null;
  const visited = new Set(before.visited);
  if (visited.has(ev.id)) return null;
  const others = idsOf(before).filter((id) => id !== ev.id);
  const unvisited = others.filter((id) => !visited.has(id));
  const pool = unvisited.length >= 3 ? unvisited : others;
  const distractors = pick(pool, 3, index)
    .map((id) => ({ id, label: labelOf(before, id) ?? id }))
    .filter((c, k, arr) => c.label !== correct && arr.findIndex((d) => d.label === c.label) === k);
  if (distractors.length === 0) return null;
  return {
    pauseAt: index,
    revealTo: index + 1,
    kind: 'visit',
    prompt: 'Which node is visited next?',
    choices: shuffleStable([{ id: ev.id, label: correct }, ...distractors], index),
    answer: ev.id,
    explanation: messageFrom(trace, index),
  };
}

function cellQuestion(trace: Trace<'grid'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'setCell' || typeof ev.value !== 'number') return null;
  const before = snapshotBefore(trace, index);
  const current = before.cells[ev.row]?.[ev.col];
  if (current === ev.value) return null;
  const v = ev.value;
  const candidates = [v - 1, v + 1, v - 2, v + 2, v * 2, Math.floor(v / 2), v + 3].filter(
    (x) => x !== v && x >= 0 && Number.isFinite(x),
  );
  const distractors = [...new Set(candidates)].slice(0, 3);
  if (distractors.length < 2) return null;
  const choices = shuffleStable(
    [v, ...distractors].map((x) => ({ id: String(x), label: String(x) })),
    index,
  );
  return {
    pauseAt: index,
    revealTo: index + 1,
    kind: 'cell',
    prompt: `What value goes into cell (${ev.row}, ${ev.col})?`,
    choices,
    answer: String(v),
    explanation: messageFrom(trace, index),
  };
}

function slotQuestion(trace: Trace<'hash'>, index: number): Question | null {
  const ev = trace.events[index];
  if (ev?.type !== 'insert') return null;
  const before = snapshotBefore(trace, index);
  const others = Array.from({ length: before.capacity }, (_, s) => s).filter((s) => s !== ev.slot);
  const distractors = pick(others, 3, index);
  if (distractors.length === 0) return null;
  return {
    pauseAt: index,
    revealTo: index + 1,
    kind: 'slot',
    prompt: `Which slot receives key ${ev.key}?`,
    choices: shuffleStable(
      [ev.slot, ...distractors].map((s) => ({ id: String(s), label: `slot ${s}` })),
      index,
    ),
    answer: String(ev.slot),
    explanation: messageFrom(trace, index),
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

/** Every askable question in the trace, thinned to at most MAX_QUESTIONS spread evenly. */
export function buildQuestions(trace: Trace, max = MAX_QUESTIONS): Question[] {
  const all: Question[] = [];
  for (let i = 0; i < trace.events.length; i++) {
    const q = questionAt(trace, i);
    if (q && (all.length === 0 || q.pauseAt > (all[all.length - 1]?.pauseAt ?? -1))) all.push(q);
  }
  if (all.length <= max) return all;
  const step = all.length / max;
  const out: Question[] = [];
  for (let k = 0; k < max; k++) {
    const q = all[Math.floor(k * step)];
    if (q) out.push(q);
  }
  return out;
}

/** The first question whose pause point is at or after the cursor. */
export function nextQuestion(questions: readonly Question[], cursor: number): Question | null {
  return questions.find((q) => q.pauseAt >= cursor) ?? null;
}
