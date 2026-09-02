import { useSyncExternalStore } from 'react';
import type { PlaybackController, PlaybackState } from '@/engine/playback';
import { useSessionStore } from '@/store/sessionStore';

export function usePlaybackController(): PlaybackController {
  return useSessionStore((s) => s.controller);
}

/** Subscribes to the playback controller; re-renders on every cursor/speed change. */
export function usePlaybackState(): PlaybackState {
  const controller = usePlaybackController();
  return useSyncExternalStore(
    (listener) => controller.subscribe(listener),
    () => controller.getState(),
    () => controller.getState(),
  );
}
