import { useCallback, useSyncExternalStore } from 'react';
import type { Category } from '@/engine/registry';

const STORAGE_KEY = 'algogarden.sections';
const listeners = new Set<() => void>();

/** One frozen empty set, so a snapshot taken before hydration stays referentially stable. */
const EMPTY: ReadonlySet<string> = new Set();

/**
 * The open sections live here rather than in localStorage, and storage is written as a
 * side-effect. Reading back from storage on every snapshot would mean that when a write throws —
 * Safari's private mode, or cookies switched off — the toggle would silently undo itself and no
 * section could ever be opened. In memory the sidebar still works; only the remembering is lost.
 *
 * useSyncExternalStore compares snapshots with Object.is, so this must be the same set until it
 * actually changes: parsing afresh each call would return a new set every render and spin forever.
 */
let cached: ReadonlySet<string> | null = null;

/** The stored sections, as a comma-separated list. Read once, on the first snapshot. */
function hydrate(): ReadonlySet<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null || raw === '' ? EMPTY : new Set(raw.split(','));
  } catch {
    return EMPTY;
  }
}

function read(): ReadonlySet<string> {
  cached ??= hydrate();
  return cached;
}

function write(next: ReadonlySet<string>): void {
  cached = next;
  try {
    if (next.size === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, [...next].join(','));
  } catch {
    /* storage may be unavailable; the section still toggles for this page */
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forgets the hydrated snapshot, so the next read comes from storage again. For tests. */
export function resetOpenSections(): void {
  cached = null;
}

/** The sections the visitor has opened, and a toggle that remembers the change. */
export function useOpenSections(): {
  open: ReadonlySet<string>;
  toggle: (category: Category) => void;
} {
  const open = useSyncExternalStore(subscribe, read, () => EMPTY);
  const toggle = useCallback((category: Category) => {
    const next = new Set(read());
    if (next.has(category)) next.delete(category);
    else next.add(category);
    write(next);
  }, []);
  return { open, toggle };
}
