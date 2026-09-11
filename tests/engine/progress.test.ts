import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  countWatched,
  isStarted,
  isWatched,
  quizTotals,
  readProgress,
  recordProgress,
  recordQuizScore,
  resetProgress,
  stepsWatched,
  subscribeProgress,
} from '@/engine/progress';

const KEY = 'algogarden.progress';

beforeEach(() => {
  localStorage.clear();
  resetProgress();
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  resetProgress();
});

describe('recording how far a page was watched', () => {
  it('remembers the furthest cursor, not the latest one', () => {
    recordProgress('bubble-sort', 200, 342);
    recordProgress('bubble-sort', 5, 342);
    expect(readProgress()['bubble-sort']?.furthest).toBe(200);
  });

  it('counts a page as watched only once the last step is reached', () => {
    recordProgress('bubble-sort', 341, 342);
    expect(isWatched(readProgress(), 'bubble-sort')).toBe(false);
    expect(isStarted(readProgress(), 'bubble-sort')).toBe(true);
    recordProgress('bubble-sort', 342, 342);
    expect(isWatched(readProgress(), 'bubble-sort')).toBe(true);
    // Watched and started are the two halves of one question, so nothing is both.
    expect(isStarted(readProgress(), 'bubble-sort')).toBe(false);
  });

  it('does not tick a page whose whole trace is a handful of events', () => {
    // Definition pages and two-node shapes finish in three steps. Ticking them the moment they
    // load would make "6 / 6" arrive before anything had been read.
    recordProgress('tiny', 3, 3);
    expect(isWatched(readProgress(), 'tiny')).toBe(false);
  });

  it('restarts the count when a shorter input replaces a longer one', () => {
    // The defect this guards. `total` moves with the input, so a cursor of 300 kept from a
    // 342-step run would read as finished against a 40-step one — a page you have not watched
    // reporting itself done because you once watched a bigger version of it.
    recordProgress('bubble-sort', 300, 342);
    recordProgress('bubble-sort', 4, 40);
    const p = readProgress()['bubble-sort'];
    expect(p?.furthest).toBe(4);
    expect(p?.total).toBe(40);
    expect(isWatched(readProgress(), 'bubble-sort')).toBe(false);
  });

  it('tells subscribers when something changes, and not when nothing does', () => {
    const seen = vi.fn();
    const stop = subscribeProgress(seen);
    recordProgress('bubble-sort', 10, 342);
    expect(seen).toHaveBeenCalledTimes(1);
    recordProgress('bubble-sort', 4, 342);
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
    recordProgress('bubble-sort', 20, 342);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('hands back the same snapshot until it changes', () => {
    // useSyncExternalStore compares snapshots with Object.is, so a fresh object per read would
    // re-render forever.
    recordProgress('bubble-sort', 10, 342);
    expect(readProgress()).toBe(readProgress());
  });
});

describe('quiz scores', () => {
  it('keeps the best attempt rather than the last', () => {
    recordQuizScore('bubble-sort', 5, 5);
    recordQuizScore('bubble-sort', 1, 5);
    expect(readProgress()['bubble-sort']?.quizCorrect).toBe(5);
  });

  it('ignores an attempt with no questions in it', () => {
    recordQuizScore('bubble-sort', 0, 0);
    expect(readProgress()['bubble-sort']).toBeUndefined();
  });
});

describe('counting over a list of pages', () => {
  const ids = ['a', 'b', 'c'];
  beforeEach(() => {
    recordProgress('a', 40, 40);
    recordProgress('b', 12, 40);
    recordQuizScore('a', 4, 5);
    recordQuizScore('b', 2, 5);
  });

  it('counts only what was finished', () => {
    expect(countWatched(readProgress(), ids)).toBe(1);
  });

  it('adds up steps and quiz answers, skipping pages never opened', () => {
    expect(stepsWatched(readProgress(), ids)).toBe(52);
    expect(quizTotals(readProgress(), ids)).toEqual({ correct: 6, total: 10 });
  });
});

describe('storage', () => {
  it('writes what it read back', () => {
    vi.useFakeTimers();
    recordProgress('bubble-sort', 342, 342);
    vi.runAllTimers();
    const raw = localStorage.getItem(KEY);
    expect(raw).not.toBeNull();
    resetProgress();
    localStorage.setItem(KEY, raw ?? '');
    expect(isWatched(readProgress(), 'bubble-sort')).toBe(true);
  });

  it('survives a hand-mangled record rather than taking the page down', () => {
    localStorage.setItem(KEY, '{"bubble-sort":{"furthest":"lots"},"broken":7,"x":null}');
    const p = readProgress();
    expect(p['bubble-sort']).toEqual({
      furthest: 0,
      total: 0,
      quizCorrect: 0,
      quizTotal: 0,
    });
    expect(p.broken).toBeUndefined();
  });

  it('survives storage that is not there at all', () => {
    localStorage.setItem(KEY, 'not json');
    expect(readProgress()).toEqual({});
  });
});

/**
 * The write is debounced by a second, which is right — a write per step froze Safari at ×4 — and
 * on its own it loses the last second. The last second is the one that matters: finishing a page
 * is what earns the tick, and closing the tab or hitting back is the likeliest thing to do
 * straight afterwards.
 */
describe('leaving the page', () => {
  it('writes what the timer has not written yet when the tab is hidden', () => {
    vi.useFakeTimers();
    recordProgress('bubble-sort', 342, 342);
    // Nothing on disk yet: the timer has a second to run.
    expect(localStorage.getItem(KEY)).toBeNull();

    // Put back afterwards: a document left permanently hidden is a trap for whatever runs next.
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });

    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    expect(stored).toMatchObject({ 'bubble-sort': { furthest: 342, total: 342 } });
    expect(document.visibilityState, 'restored for whatever runs next').not.toBe('hidden');
  });

  it('writes on pagehide too, which is what the back-forward cache fires', () => {
    vi.useFakeTimers();
    recordProgress('merge-sort', 120, 120);
    expect(localStorage.getItem(KEY)).toBeNull();

    window.dispatchEvent(new Event('pagehide'));

    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toMatchObject({
      'merge-sort': { furthest: 120 },
    });
  });

  it('does not write twice for one change', () => {
    // The timer is cancelled when the early write happens, so a page that is hidden and then
    // comes back does not re-run a flush for a record nothing has touched since.
    vi.useFakeTimers();
    recordProgress('quick-sort', 50, 50);
    window.dispatchEvent(new Event('pagehide'));
    const first = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    vi.advanceTimersByTime(5000);
    expect(localStorage.getItem(KEY), 'the cancelled timer did not fire later').toBeNull();
    expect(first).not.toBeNull();
  });
});
