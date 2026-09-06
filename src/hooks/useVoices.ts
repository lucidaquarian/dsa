import { useCallback, useSyncExternalStore } from 'react';
import { rankVoices } from '@/engine/speech';
import { readVoicePreference, writeVoicePreference } from './useNarration';

const listeners = new Set<() => void>();
const NONE: SpeechSynthesisVoice[] = [];

/**
 * `getVoices()` is empty on the first call in Chrome and fills in asynchronously, so the list has
 * to be read again when `voiceschanged` fires rather than once at mount. The snapshot is cached
 * because `useSyncExternalStore` compares with Object.is and `getVoices()` returns a new array
 * each call, which would re-render without end.
 */
let cached: SpeechSynthesisVoice[] = NONE;
let subscribed = false;

function refresh(): void {
  const next = readVoices();
  const same = next.length === cached.length && next.every((v, i) => v.name === cached[i]?.name);
  if (same) return;
  cached = rankVoices(next).map((ranked) => {
    const match = next.find((v) => v.name === ranked.name);
    if (!match) throw new Error(`Ranked voice ${ranked.name} vanished`);
    return match;
  });
  for (const l of listeners) l();
}

/**
 * The installed voices, or none. Everything here is defensive because narration is decoration:
 * a partial speech implementation must not throw out of a render and take the page with it,
 * which is what an unguarded `addEventListener` did on a synthesis object that lacked one.
 */
function readVoices(): SpeechSynthesisVoice[] {
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return NONE;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!subscribed && typeof window !== 'undefined' && window.speechSynthesis) {
    subscribed = true;
    const speech = window.speechSynthesis;
    try {
      // Chrome fills the list asynchronously and announces it here. Safari has only the
      // property form, and a stub may have neither; in that case the first read is all there is.
      if (typeof speech.addEventListener === 'function') {
        speech.addEventListener('voiceschanged', refresh);
      } else {
        speech.onvoiceschanged = refresh;
      }
    } catch {
      /* no announcement available; the list read below is what there is */
    }
    refresh();
  }
  return () => {
    listeners.delete(listener);
  };
}

function read(): SpeechSynthesisVoice[] {
  return cached;
}

/** Forgets the cached voice list. For tests. */
export function resetVoices(): void {
  cached = NONE;
  subscribed = false;
}

/** The installed English voices, best first, and the visitor's choice among them. */
export function useVoices(): {
  voices: SpeechSynthesisVoice[];
  chosen: string | null;
  choose: (name: string | null) => void;
} {
  const voices = useSyncExternalStore(subscribe, read, () => NONE);
  const chosen = useSyncExternalStore(subscribe, readVoicePreference, () => null);
  const choose = useCallback((name: string | null) => {
    writeVoicePreference(name);
    for (const l of listeners) l();
  }, []);
  return { voices, chosen, choose };
}
