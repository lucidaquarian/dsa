import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'algogarden.reference';
const listeners = new Set<() => void>();

export const REFERENCE_TABS = ['code', 'learn', 'input'] as const;
export type ReferenceTab = (typeof REFERENCE_TABS)[number];

export interface ReferenceView {
  open: boolean;
  tab: ReferenceTab;
}

/**
 * Open, on the listing. One frozen object, so a snapshot taken before hydration — and every
 * server snapshot — stays referentially stable.
 */
const DEFAULT: ReferenceView = Object.freeze({ open: true, tab: 'code' });

/**
 * Whether the reference panel is open, and which tab it is on.
 *
 * It lived in the panel's own `useState`, which looked right and was not: `AlgorithmPage` renders
 * 'Loading…' in place of the whole step card while the next trace is built, so moving to another
 * algorithm unmounts the panel and takes the state with it. A reader who put the panel away to
 * watch the drawing got it back, open and on `Code`, on every page they moved to — the preference
 * was reasserted against them a few hundred times through the catalogue.
 *
 * Here rather than in `sessionStore` because that store holds what is being run — the algorithm,
 * the input, the trace, the controller — and is replaced wholesale by `select`. This is a
 * preference about the furniture, true across every page and worth surviving a reload, which is
 * what `useOpenSections` and `useTheme` already do; this follows their shape exactly.
 *
 * Storage is a side-effect of the write, never the source of a read. When a write throws —
 * Safari's private mode, cookies switched off — the panel still opens and closes for this visit
 * and only the remembering is lost; reading back from storage each snapshot would instead make
 * the control silently undo itself.
 */
let cached: ReferenceView | null = null;

function hydrate(): ReferenceView {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null || raw === '') return DEFAULT;
    const [open, tab] = raw.split(',');
    // A stored value is only as good as its parse: anything unrecognised falls back to the
    // default rather than putting the panel on a tab that does not exist.
    const known = REFERENCE_TABS.find((t) => t === tab) ?? DEFAULT.tab;
    return Object.freeze({ open: open !== 'shut', tab: known });
  } catch {
    return DEFAULT;
  }
}

function read(): ReferenceView {
  cached ??= hydrate();
  return cached;
}

function write(next: ReferenceView): void {
  cached = Object.freeze(next);
  try {
    localStorage.setItem(STORAGE_KEY, `${next.open ? 'open' : 'shut'},${next.tab}`);
  } catch {
    /* storage may be unavailable; the panel still opens and closes for this visit */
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
export function resetReferencePanel(): void {
  cached = null;
}

/** How the reference panel is set up, and the two ways to change it. */
export function useReferencePanel(): {
  view: ReferenceView;
  setOpen: (open: boolean) => void;
  setTab: (tab: ReferenceTab) => void;
} {
  const view = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const setOpen = useCallback((open: boolean) => {
    write({ ...read(), open });
  }, []);
  const setTab = useCallback((tab: ReferenceTab) => {
    // Picking a tab on a panel that is put away means wanting it back on that tab.
    write({ open: true, tab });
  }, []);
  return { view, setOpen, setTab };
}
