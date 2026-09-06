import { useCallback, useEffect, useRef, useState } from 'react';
import { narrationSteps, stepAfter, stepAt, toUtterances } from '@/engine/narration';
import type { PlaybackController } from '@/engine/playback';
import { SPEECH_RATE, bestVoice, forSpeech } from '@/engine/speech';
import { usePlaybackController } from './usePlayback';

/** The browser speech API, or null where there is none (older Safari, jsdom, SSR). */
function synth(): SpeechSynthesis | null {
  if (typeof window === 'undefined') return null;
  return window.speechSynthesis ?? null;
}

export function narrationSupported(): boolean {
  return synth() !== null && typeof window.SpeechSynthesisUtterance === 'function';
}

/** Idle, reading, or held mid-sentence because the animation is playing. */
export type NarrationState = 'idle' | 'speaking' | 'paused';

/**
 * Milliseconds to wait for an utterance that has begun. At the 35-word cap a chunk is about
 * fourteen seconds; this is generous enough for a slow voice and short enough that a lost `end`
 * event does not park the walk for good. The timer is suspended while the run is paused, or a
 * long pause would look exactly like a lost event.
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

/** How long to wait before deciding the browser ignored `pause()`. */
const PAUSE_CHECK_MS = 120;

/**
 * A run in flight. `paused` is read by the walk; the two handlers are installed by whichever
 * utterance is currently being spoken, so its watchdog can be suspended and restarted.
 */
interface Run {
  paused: boolean;
  suspend: (() => void) | null;
  resume: (() => void) | null;
}

/**
 * Speaks the narration of each step and advances the cursor when the words run out, so the
 * drawing is always showing the step being described. See `engine/narration.ts` for why the
 * voice drives the cursor rather than the other way round.
 *
 * Narration and playback are one exclusive mode. Starting one holds the other: this hook watches
 * the playback controller rather than any particular button, so the Play button, the space bar
 * and anything else that starts playback all hold the voice alike.
 */
export function useNarration(): {
  state: NarrationState;
  supported: boolean;
  start: () => void;
  stop: () => void;
} {
  const controller = usePlaybackController();
  const [state, setState] = useState<NarrationState>('idle');
  // The run is identified by a token so that a stale utterance callback — one that fires after
  // the user pressed stop, or navigated — cannot advance the cursor of the run that replaced it.
  const token = useRef(0);
  const run = useRef<Run | null>(null);
  const supported = narrationSupported();

  const stop = useCallback(() => {
    token.current += 1;
    run.current = null;
    synth()?.cancel();
    setState('idle');
  }, []);

  const start = useCallback(() => {
    const speech = synth();
    if (!speech) return;
    controller.pause();
    // Resuming a run that the animation interrupted, rather than beginning a new one.
    const held = run.current;
    if (held?.paused === true) {
      held.paused = false;
      speech.resume();
      held.resume?.();
      setState('speaking');
      return;
    }
    token.current += 1;
    const mine = token.current;
    const fresh: Run = { paused: false, suspend: null, resume: null };
    run.current = fresh;
    setState('speaking');
    void speakFrom(
      controller,
      speech,
      fresh,
      () => token.current === mine,
      () => {
        if (token.current !== mine) return;
        run.current = null;
        setState('idle');
      },
    );
  }, [controller]);

  // Playback starting is the signal to hold the voice, whichever control started it.
  useEffect(() => {
    return controller.subscribe((playback) => {
      const active = run.current;
      if (!playback.playing || !active || active.paused) return;
      const speech = synth();
      if (!speech) return;
      active.paused = true;
      active.suspend?.();
      speech.pause();
      setState('paused');
      // Chrome on Linux and some Android builds accept `pause()` and carry on talking. When the
      // browser does not report itself paused, cancel outright instead of leaving a voice
      // running over an animation; the step is re-read from its start on the way back.
      window.setTimeout(() => {
        if (run.current !== active || !active.paused) return;
        if (!speech.paused) {
          token.current += 1;
          run.current = null;
          speech.cancel();
          setState('idle');
        }
      }, PAUSE_CHECK_MS);
    });
  }, [controller]);

  // Leaving the page, or unmounting, must not leave a voice talking over the next one.
  // The walk clears its own state when it runs out of steps, so there is no second path here.
  useEffect(() => stop, [stop]);

  return { state, supported, start, stop };
}

/**
 * Walks the trace from the current cursor, speaking each distinct narration and moving the
 * cursor to the step it describes before the words for it begin.
 */
async function speakFrom(
  controller: PlaybackController,
  speech: SpeechSynthesis,
  run: Run,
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
      const spoke = await speakOne(speech, chunk, run, live);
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
 * One utterance, resolving when it ends. Never rejects: a voice that fails must not stall the
 * walk. Reports whether the browser ever actually began speaking.
 */
function speakOne(
  speech: SpeechSynthesis,
  text: string,
  run: Run,
  live: () => boolean,
): Promise<Spoke> {
  return new Promise((resolve) => {
    if (!live()) {
      resolve('silent');
      return;
    }
    const utterance = new SpeechSynthesisUtterance(forSpeech(text));
    const voice = chosenVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = SPEECH_RATE;

    let started = false;
    let settled = false;
    let timer = window.setTimeout(finish, START_TIMEOUT_MS);

    function finish(): void {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      run.suspend = null;
      run.resume = null;
      resolve(started ? 'spoke' : 'silent');
    }
    // While the animation holds the voice, the watchdog has to stop counting: a two-minute pause
    // is not a lost `end` event, and treating it as one would advance the cursor in silence.
    run.suspend = () => {
      window.clearTimeout(timer);
    };
    run.resume = () => {
      if (!settled) timer = window.setTimeout(finish, SPOKEN_TIMEOUT_MS);
    };

    utterance.onstart = () => {
      started = true;
      window.clearTimeout(timer);
      if (!run.paused) timer = window.setTimeout(finish, SPOKEN_TIMEOUT_MS);
    };
    utterance.onend = finish;
    // `error` fires on cancel too, which is exactly when the walk should stop rather than throw.
    utterance.onerror = finish;
    speech.speak(utterance);
  });
}

/** The visitor's chosen voice if it is still installed, otherwise the best one available. */
function chosenVoice(): SpeechSynthesisVoice | null {
  const voices = synth()?.getVoices() ?? [];
  if (voices.length === 0) return null;
  const wanted = readVoicePreference();
  const exact = voices.find((v) => v.name === wanted);
  if (exact) return exact;
  const best = bestVoice(voices);
  return voices.find((v) => v.name === best?.name) ?? null;
}

const VOICE_KEY = 'algogarden.voice';

export function readVoicePreference(): string | null {
  try {
    return localStorage.getItem(VOICE_KEY);
  } catch {
    return null;
  }
}

export function writeVoicePreference(name: string | null): void {
  try {
    if (name === null) localStorage.removeItem(VOICE_KEY);
    else localStorage.setItem(VOICE_KEY, name);
  } catch {
    /* storage may be unavailable; the choice still applies for this page */
  }
}
