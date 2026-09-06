import { useCallback, useEffect, useRef, useState } from 'react';
import { narrationSteps, stepAfter, stepAt, toUtterances } from '@/engine/narration';
import type { PlaybackController } from '@/engine/playback';
import { usePlaybackController } from './usePlayback';

/** The browser speech API, or null where there is none (older Safari, jsdom, SSR). */
function synth(): SpeechSynthesis | null {
  if (typeof window === 'undefined') return null;
  return window.speechSynthesis ?? null;
}

export function narrationSupported(): boolean {
  return synth() !== null && typeof window.SpeechSynthesisUtterance === 'function';
}

/**
 * Speaks the narration of each step and advances the cursor when the words run out, so the
 * drawing is always showing the step being described. See `engine/narration.ts` for why the
 * voice drives the cursor rather than the other way round.
 */
export function useNarration(): {
  speaking: boolean;
  supported: boolean;
  start: () => void;
  stop: () => void;
} {
  const controller = usePlaybackController();
  const [speaking, setSpeaking] = useState(false);
  // The run is identified by a token so that a stale utterance callback — one that fires after
  // the user pressed stop, or navigated — cannot advance the cursor of the run that replaced it.
  const run = useRef(0);
  const supported = narrationSupported();

  const stop = useCallback(() => {
    run.current += 1;
    synth()?.cancel();
    setSpeaking(false);
  }, []);

  const start = useCallback(() => {
    const speech = synth();
    if (!speech) return;
    controller.pause();
    run.current += 1;
    const token = run.current;
    setSpeaking(true);
    void speakFrom(
      controller,
      speech,
      () => run.current === token,
      () => {
        if (run.current === token) setSpeaking(false);
      },
    );
  }, [controller]);

  // Leaving the page, or unmounting, must not leave a voice talking over the next one.
  // The walk clears the flag itself when it runs out of steps, so there is no second path here.
  useEffect(() => stop, [stop]);

  return { speaking, supported, start, stop };
}

/**
 * Walks the trace from the current cursor, speaking each distinct narration and moving the
 * cursor to the step it describes before the words for it begin.
 */
async function speakFrom(
  controller: PlaybackController,
  speech: SpeechSynthesis,
  live: () => boolean,
  done: () => void,
): Promise<void> {
  const trace = controller.getTrace();
  if (!trace) {
    done();
    return;
  }
  const steps = narrationSteps(trace);
  speech.cancel();
  // Speak the step the cursor is already on before moving, so starting mid-way says where it is
  // rather than skipping straight to the next thing.
  let step = stepAt(steps, controller.getState().cursor);
  step ??= stepAfter(steps, controller.getState().cursor);
  let first = true;
  while (step !== null && live()) {
    controller.seek(step.cursor);
    for (const chunk of toUtterances(step.text)) {
      if (!live()) break;
      const spoke = await speakOne(speech, chunk, live);
      // If the very first utterance never began, there is no voice on this machine. Racing
      // silently through 300 steps would be worse than stopping and leaving the page where it is.
      if (first && spoke === 'silent' && live()) {
        done();
        return;
      }
      first = false;
    }
    if (!live()) break;
    step = stepAfter(steps, step.cursor);
  }
  if (live()) controller.finish();
  done();
}

/** How the browser answered a request to speak. */
type Spoke = 'spoke' | 'silent';

/**
 * Milliseconds to wait for an utterance that has begun. Speech runs near 2.5 words a second, so
 * even a thirty-word chunk is about twelve; this is generous enough for a slow voice and short
 * enough that a lost `end` event does not park the walk for good.
 */
const SPOKEN_TIMEOUT_MS = 45_000;

/**
 * How long to give the browser to *start* speaking. A working engine fires `start` almost at
 * once. Where `speechSynthesis` exists but no voice is installed — Linux without
 * speech-dispatcher, and headless Chromium, where this was found — `speak` fires neither `start`
 * nor `end` nor `error`, and without this the walk parks on step one with the button stuck on
 * Stop, which is a dead control rather than a quiet one.
 */
const START_TIMEOUT_MS = 1500;

/**
 * One utterance, resolving when it ends. Never rejects: a voice that fails must not stall the
 * walk. Reports whether the browser ever actually began speaking.
 */
function speakOne(speech: SpeechSynthesis, text: string, live: () => boolean): Promise<Spoke> {
  return new Promise((resolve) => {
    if (!live()) {
      resolve('silent');
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    let started = false;
    let settled = false;
    let timer = window.setTimeout(() => {
      finish();
    }, START_TIMEOUT_MS);
    function finish(): void {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(started ? 'spoke' : 'silent');
    }
    utterance.onstart = () => {
      started = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, SPOKEN_TIMEOUT_MS);
    };
    utterance.onend = finish;
    // `error` fires on cancel too, which is exactly when the walk should stop rather than throw.
    utterance.onerror = finish;
    speech.speak(utterance);
  });
}
