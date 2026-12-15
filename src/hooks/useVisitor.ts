import { useSyncExternalStore } from 'react';
import { NAME_MAX } from '@/lib/visitorInput';

/**
 * Who is visiting, as a name and nothing else.
 *
 * There is no account here and nothing to authenticate against: this is a static site served
 * from a CDN, so the name is a greeting, not a credential. What is stored here never leaves
 * this browser — but the name does not *only* live here: the sign-in screen posts it, with the
 * address beside it, to `/api/arrival`, and the daily digest mails both on. See
 * `src/lib/announceArrival.ts`. This module is the local half and nothing more; do not read it
 * as the whole account of where the name goes.
 */
const STORAGE_KEY = 'algogarden.visitor';

const listeners = new Set<() => void>();

/**
 * Cached because `useSyncExternalStore` compares snapshots by identity and calls this on every
 * render: reading storage afresh each time returns an equal string, which is fine, but the
 * cache also keeps the value stable when storage throws midway through a session.
 */
let cached: string | null | undefined;

/** The stored name, or `null` for a visitor who has not been through the door. */
export function readVisitor(): string | null {
  if (cached !== undefined) return cached;
  let value: string | null = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const trimmed = raw === null ? '' : raw.trim().slice(0, NAME_MAX);
    value = trimmed === '' ? null : trimmed;
  } catch {
    /* storage may be unavailable; the visitor is simply not signed in */
  }
  cached = value;
  return value;
}

function publish(next: string | null): void {
  cached = next;
  try {
    if (next === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage may be unavailable; the name still holds for this page */
  }
  for (const l of listeners) l();
}

/**
 * Records the name. An empty or whitespace-only name is refused rather than stored as a signed
 * -in visitor with no name: the screen requires one, and silently accepting nothing would make
 * the requirement a lie.
 */
export function signIn(name: string): boolean {
  const trimmed = name.trim().slice(0, NAME_MAX);
  if (trimmed === '') return false;
  publish(trimmed);
  return true;
}

export function signOut(): void {
  publish(null);
}

/** Test seam: drops the cache so a test that writes storage directly is seen. */
export function resetVisitor(): void {
  cached = undefined;
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useVisitor(): { name: string | null; signedIn: boolean } {
  const name = useSyncExternalStore(subscribe, readVisitor, () => null);
  return { name, signedIn: name !== null };
}
