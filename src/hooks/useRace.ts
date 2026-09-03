import { useEffect, useState, useSyncExternalStore } from 'react';
import { RaceController } from '@/engine/race';
import type { RaceState } from '@/engine/race';

/** One race controller per page instance, disposed on unmount. */
export function useRaceController(): RaceController {
  const [controller] = useState(() => new RaceController());
  useEffect(
    () => () => {
      controller.dispose();
    },
    [controller],
  );
  return controller;
}

/** Subscribes to the race; re-renders whenever any lane's cursor, the speed, or playing changes. */
export function useRaceState(controller: RaceController): RaceState {
  return useSyncExternalStore(
    (listener) => controller.subscribe(listener),
    () => controller.getState(),
    () => controller.getState(),
  );
}
