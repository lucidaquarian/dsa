import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { decodeShare, encodeShare, sameJson } from '@/engine/share';
import { usePlaybackController } from './usePlayback';
import { useSessionStore } from '@/store/sessionStore';

/**
 * Restores `?seed`, `?input`, and `?step` from the address bar when an algorithm page opens, and
 * afterwards keeps the seed (and a hand-edited input) in the bar so the current view can be copied.
 * The step is only written by the Share button; playback would otherwise rewrite history constantly.
 */
export function useShareUrl(algorithmId: string): void {
  const [params, setParams] = useSearchParams();
  const controller = usePlaybackController();
  const algorithm = useSessionStore((s) => s.algorithm);
  const seed = useSessionStore((s) => s.seed);
  const input = useSessionStore((s) => s.input);
  const select = useSessionStore((s) => s.select);
  const restore = useSessionStore((s) => s.restore);
  const restoredFor = useRef<string | null>(null);

  // Load: honour the URL once per algorithm id, otherwise fall back to the normal selection.
  useEffect(() => {
    if (restoredFor.current === algorithmId) return;
    restoredFor.current = algorithmId;
    const shared = decodeShare(params.toString());
    if (shared.seed === undefined && shared.input === undefined) {
      // Nothing after it depends on the trace, so this one only needs starting, not awaiting.
      void select(algorithmId);
      return;
    }
    // Awaited, because the clamp below reads the length of the trace `restore` produces. The
    // implementation arrives over the network now, so reading it in the same tick gives 0 and
    // every `?step` link lands on the first frame.
    void (async () => {
      await restore(algorithmId, shared.seed ?? 1, shared.input);
      if (shared.step === undefined) return;
      const total = controller.getState().total;
      controller.seek(Math.min(shared.step, total));
    })();
  }, [algorithmId, params, select, restore, controller]);

  // Sync: reflect seed and hand-edited input in the bar without adding history entries.
  useEffect(() => {
    if (algorithm?.id !== algorithmId) return;
    const seeded = sameJson(input, algorithm.generateInput(seed));
    const next = encodeShare({ seed, input: seeded ? undefined : input });
    if (next !== params.toString()) setParams(next, { replace: true });
  }, [algorithm, algorithmId, seed, input, params, setParams]);
}
