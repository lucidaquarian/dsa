import { useEffect, useSyncExternalStore } from 'react';
import { type Progress, readProgress, recordProgress, subscribeProgress } from '@/engine/progress';

const EMPTY: Progress = Object.freeze({});

/** What has been watched so far. Re-renders when any of it changes. */
export function useProgress(): Progress {
  return useSyncExternalStore(subscribeProgress, readProgress, () => EMPTY);
}

/**
 * Reports the cursor as it moves, without subscribing the caller to the result. A page that both
 * wrote progress and re-rendered on it would re-render on every step for a number it does not
 * show; the sidebar and the topic grid are the ones that want to hear about it.
 */
export function useProgressRecorder(algorithmId: string, cursor: number, total: number): void {
  useEffect(() => {
    if (algorithmId === '' || total === 0) return;
    recordProgress(algorithmId, cursor, total);
  }, [algorithmId, cursor, total]);
}
