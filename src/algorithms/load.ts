import type { AlgorithmMeta } from '@/engine/registry';
import { LOADERS } from './loaders.generated';

/**
 * The implementation for one page, fetched the first time it is asked for.
 *
 * Memoised on the resolved value rather than on the promise's result, so a second visit to a page
 * — a Prev then a Next, the share link for somewhere already seen — costs nothing. A rejection
 * evicts its entry instead of being cached: a chunk that failed to arrive because the network
 * dropped should be retried on the next attempt, not remembered as broken for the session.
 */
const loaded = new Map<string, Promise<AlgorithmMeta>>();

export function loadAlgorithm(id: string): Promise<AlgorithmMeta> | undefined {
  const already = loaded.get(id);
  if (already) return already;
  const loader = LOADERS[id];
  // `noUncheckedIndexedAccess` is on, and an unknown id is a 404 rather than a crash.
  if (loader === undefined) return undefined;
  const pending = loader().catch((reason: unknown) => {
    loaded.delete(id);
    throw reason instanceof Error ? reason : new Error(String(reason));
  });
  loaded.set(id, pending);
  return pending;
}

/** Forgets what has been loaded. For tests. */
export function resetLoadedAlgorithms(): void {
  loaded.clear();
}
