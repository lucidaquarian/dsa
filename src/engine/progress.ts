/**
 * What the visitor has actually watched, kept between visits.
 *
 * Every progress figure in the design reduces to one of three numbers per algorithm: how far
 * through its trace you got, how long that trace was, and how a quiz on it went. Stage progress,
 * the tick beside a name in the sidebar, a topic's "12 done" and the stage-complete summary are
 * all counts over those records, so they are derived here rather than stored separately — two
 * stored copies of the same fact drift the moment one write fails.
 */

export interface AlgorithmProgress {
  /** Highest cursor reached, over every visit. */
  furthest: number;
  /** Length of the trace that cursor was reached in, so `furthest` can be read as a fraction. */
  total: number;
  /** Best quiz attempt, not the last: replaying to check an answer should not cost you a score. */
  quizCorrect: number;
  quizTotal: number;
}

export type Progress = Readonly<Record<string, AlgorithmProgress>>;

const STORAGE_KEY = 'algogarden.progress';

/**
 * The trace has to be more than a formality before finishing it means anything. Pages whose
 * whole trace is a handful of events — a two-node graph shape, a definition page — would
 * otherwise tick themselves the moment they loaded.
 */
const MIN_STEPS = 4;

/** One frozen empty record, so a snapshot taken before hydration stays referentially stable. */
const EMPTY: Progress = Object.freeze({});

const listeners = new Set<() => void>();

/**
 * useSyncExternalStore compares snapshots with Object.is, so this has to be the same object
 * until it actually changes. Parsing storage afresh on every read would hand back a new object
 * every render and spin forever.
 */
let cached: Progress | null = null;

/** Storage is written behind a timer: at ×4 the cursor advances faster than every frame, and a
 *  write per step froze the page on Safari. The in-memory record is always current; only the
 *  remembering lags, by at most this long. */
const FLUSH_MS = 1000;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * Parses defensively. This is the one value a visitor can edit by hand, and a half-written or
 * hand-mangled entry must not take the page down with it — an unreadable record is no record.
 */
function hydrate(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null || raw === '') return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return EMPTY;
    const out: Record<string, AlgorithmProgress> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (!isRecord(value)) continue;
      out[id] = {
        furthest: Math.max(0, num(value.furthest)),
        total: Math.max(0, num(value.total)),
        quizCorrect: Math.max(0, num(value.quizCorrect)),
        quizTotal: Math.max(0, num(value.quizTotal)),
      };
    }
    return out;
  } catch {
    return EMPTY;
  }
}

export function readProgress(): Progress {
  cached ??= hydrate();
  return cached;
}

function flush(): void {
  flushTimer = null;
  try {
    const value = readProgress();
    if (Object.keys(value).length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* storage may be unavailable; progress still counts for this visit */
  }
}

function commit(next: Progress): void {
  cached = next;
  for (const l of listeners) l();
  flushTimer ??= setTimeout(flush, FLUSH_MS);
  armHideFlush();
}

/**
 * Write whatever is still waiting when the page goes away.
 *
 * The debounce above is right — a write per step froze Safari at ×4 — but on its own it loses
 * the last second, and the last second is the one that matters: finishing a page is what earns
 * the tick, and closing the tab or hitting back is the likeliest thing to do straight afterwards.
 *
 * `visibilitychange` to hidden rather than `beforeunload`, which iOS does not fire reliably when
 * an app is backgrounded or a tab is swiped away; `pagehide` as well, for the back-forward cache.
 * Registered on the first write rather than at import, so a module nobody has written to adds no
 * listeners, and once only.
 */
let hideFlushArmed = false;

function armHideFlush(): void {
  if (hideFlushArmed || typeof document === 'undefined') return;
  hideFlushArmed = true;
  const onHide = (): void => {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flush();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') onHide();
  });
  window.addEventListener('pagehide', onHide);
}

/** Writes anything the timer has not yet written. Exposed for the tests, and for a reset. */
export function flushProgress(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  flush();
}

export function subscribeProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const blank = (): AlgorithmProgress => ({
  furthest: 0,
  total: 0,
  quizCorrect: 0,
  quizTotal: 0,
});

/**
 * Records how far through `algorithmId` the cursor has been. Only ever moves forward, so
 * scrubbing back to the start does not un-watch a page you have already finished.
 *
 * `total` is taken from the trace being watched rather than remembered, because it moves: the
 * same algorithm on a longer input is a longer trace. Storing the newest one keeps `furthest`
 * honest as a fraction — an old cursor of 300 against a new total of 40 would otherwise read as
 * finished on an input you have not watched.
 */
export function recordProgress(algorithmId: string, cursor: number, total: number): void {
  const current = readProgress();
  const prev = current[algorithmId] ?? blank();
  // A shorter input restarts the count rather than inheriting a cursor it cannot reach.
  const furthest = total < prev.total ? cursor : Math.max(prev.furthest, cursor);
  if (furthest === prev.furthest && total === prev.total && algorithmId in current) return;
  commit({ ...current, [algorithmId]: { ...prev, furthest, total } });
}

/** Records a quiz attempt, keeping the better of it and whatever is already stored. */
export function recordQuizScore(algorithmId: string, correct: number, total: number): void {
  if (total === 0) return;
  const current = readProgress();
  const prev = current[algorithmId] ?? blank();
  if (prev.quizTotal >= total && prev.quizCorrect >= correct) return;
  commit({
    ...current,
    [algorithmId]: {
      ...prev,
      quizCorrect: Math.max(prev.quizCorrect, correct),
      quizTotal: Math.max(prev.quizTotal, total),
    },
  });
}

/** Forgets everything. Offered to the visitor, and used to isolate tests. */
export function resetProgress(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  cached = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to forget */
  }
  for (const l of listeners) l();
}

/** True once the trace has been watched to its last step. */
export function isWatched(progress: Progress, algorithmId: string): boolean {
  const p = progress[algorithmId];
  return p !== undefined && p.total >= MIN_STEPS && p.furthest >= p.total;
}

/** True once it has been started but not finished — the state a "Continue" link is for. */
export function isStarted(progress: Progress, algorithmId: string): boolean {
  const p = progress[algorithmId];
  return p !== undefined && p.furthest > 0 && !isWatched(progress, algorithmId);
}

/** How many of `algorithmIds` have been watched through. */
export function countWatched(progress: Progress, algorithmIds: readonly string[]): number {
  return algorithmIds.reduce((n, id) => (isWatched(progress, id) ? n + 1 : n), 0);
}

/** Best quiz totals across `algorithmIds`, for a stage summary. */
export function quizTotals(
  progress: Progress,
  algorithmIds: readonly string[],
): { correct: number; total: number } {
  let correct = 0;
  let total = 0;
  for (const id of algorithmIds) {
    const p = progress[id];
    if (!p) continue;
    correct += p.quizCorrect;
    total += p.quizTotal;
  }
  return { correct, total };
}

/** Steps watched across `algorithmIds` — the furthest each one got, added up. */
export function stepsWatched(progress: Progress, algorithmIds: readonly string[]): number {
  return algorithmIds.reduce((n, id) => n + (progress[id]?.furthest ?? 0), 0);
}
