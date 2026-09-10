import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'algogarden.coached';
const listeners = new Set<() => void>();

export interface CoachState {
  /** True once the callouts have been dismissed, for good. */
  seen: boolean;
  /** Which callout is showing, 1-based. */
  step: number;
}

/**
 * Whether the first-visit callouts have been dismissed, and which one is up.
 *
 * Module state rather than component state because the two callouts live in different corners
 * of the page — one against the transport, one against the explanation card — and each has to
 * know when the other has been stepped past. Held in memory and written to storage as a side
 * effect, like the open sections: if the write throws, dismissing still works for this visit,
 * which is the half that matters, whereas reading storage back on every snapshot would make the
 * marks reappear the instant they were dismissed.
 */
let cached: CoachState | null = null;

const DISMISSED: CoachState = Object.freeze({ seen: true, step: 1 });

function hydrate(): CoachState {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1' ? DISMISSED : { seen: false, step: 1 };
  } catch {
    // Unreadable storage counts as already seen. A visitor who cannot be remembered would
    // otherwise be taught the same two things on every page of the catalogue.
    return DISMISSED;
  }
}

function read(): CoachState {
  cached ??= hydrate();
  return cached;
}

function set(next: CoachState): void {
  cached = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forgets the dismissal, so the callouts show again. For tests. */
export function resetCoachMarks(): void {
  cached = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to forget */
  }
  for (const l of listeners) l();
}

/** The callout state, with a way to move on and a way to be done with them. */
export function useCoachMarks(): CoachState & { advance: () => void; dismiss: () => void } {
  const state = useSyncExternalStore(subscribe, read, () => DISMISSED);
  const advance = useCallback(() => {
    set({ seen: false, step: read().step + 1 });
  }, []);
  const dismiss = useCallback(() => {
    set(DISMISSED);
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* dismissed for this visit either way */
    }
  }, []);
  return { ...state, advance, dismiss };
}
