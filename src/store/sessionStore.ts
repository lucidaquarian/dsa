import { create } from 'zustand';
import { registry } from '@/algorithms';
import { PlaybackController } from '@/engine/playback';
import { randomSeed } from '@/engine/random';
import type { AlgorithmMeta } from '@/engine/registry';
import type { Trace } from '@/engine/trace';
import { completeInput, validateInput } from '@/engine/validate';

export interface SessionState {
  algorithm: AlgorithmMeta | null;
  seed: number;
  input: unknown;
  trace: Trace | null;
  error: string | null;
  controller: PlaybackController;
  /** Select an algorithm by id and generate a fresh input for it. */
  select: (id: string, seed?: number) => void;
  /** New random input for the current algorithm. */
  regenerate: () => void;
  /** Replace the input (from the input panel) and re-run. */
  setInput: (input: unknown) => void;
  /** Load an algorithm at a given seed, with an optional hand-edited input, even if it is already selected. */
  restore: (id: string, seed: number, input?: unknown) => void;
}

/**
 * Runs an input, having first asked the algorithm's own schema whether it is one it accepts.
 *
 * The check is not belt and braces over the Edit panel, which validates what it types. It is for
 * the other door: a link carries its input as base64 and `decodeShare` will hand back any JSON
 * object at all. Unchecked, that reached `run()` — and an array twenty-five times longer than the
 * schema allows is not a slow page, it is a dead tab (see `engine/validate`).
 */
function runSafely(
  algorithm: AlgorithmMeta,
  input: unknown,
  { trusted = false }: { trusted?: boolean } = {},
): { trace: Trace | null; error: string | null } {
  // Only what came from outside is measured against the schema. An input this application
  // generated is our own code, and if it disagrees with its own schema that is a bug to fail a
  // test over, not a page to refuse at runtime — three pages did disagree, and validating the
  // generated input would have taken all three down while the whole suite stayed green.
  // `tests/algorithms/schemaAgreement.test.ts` is where that disagreement is caught now.
  if (!trusted) {
    const invalid = validateInput(algorithm.inputSchema, input);
    if (invalid !== null) return { trace: null, error: invalid };
  }
  try {
    return { trace: algorithm.run(input), error: null };
  } catch (err) {
    return { trace: null, error: err instanceof Error ? err.message : String(err) };
  }
}

export const useSessionStore = create<SessionState>((set, get) => ({
  algorithm: null,
  seed: 1,
  input: null,
  trace: null,
  error: null,
  controller: new PlaybackController(),

  select(id, seed = randomSeed()) {
    const algorithm = registry.byId(id);
    if (!algorithm) {
      set({ algorithm: null, trace: null, input: null, error: `Unknown algorithm: ${id}` });
      return;
    }
    const current = get();
    // Already showing this page at this seed: nothing to do. The seed used to be ignored
    // entirely here, so `select(id, 5)` on the page you were already on was a silent no-op and
    // the argument promised something it did not do.
    if (current.algorithm?.id === id && current.trace && current.seed === seed) return;
    const input = algorithm.generateInput(seed);
    const { trace, error } = runSafely(algorithm, input, { trusted: true });
    if (trace) current.controller.load(trace);
    set({ algorithm, seed, input, trace, error });
  },

  regenerate() {
    const { algorithm, controller } = get();
    if (!algorithm) return;
    const seed = randomSeed();
    const input = algorithm.generateInput(seed);
    const { trace, error } = runSafely(algorithm, input, { trusted: true });
    if (trace) controller.load(trace);
    set({ seed, input, trace, error });
  },

  setInput(input) {
    const { algorithm, controller } = get();
    if (!algorithm) return;
    // Completed against the input on screen, which is whole: the panel sends every field, but a
    // caller that sends only the one it changed would otherwise hand the page an input with a
    // hole in it, and `completeInput` is where that stops being each page's problem.
    const whole = completeInput(get().input, input);
    const { trace, error } = runSafely(algorithm, whole);
    if (trace) controller.load(trace);
    set({ input: whole, trace, error });
  },

  restore(id, seed, override) {
    const algorithm = registry.byId(id);
    if (!algorithm) {
      set({ algorithm: null, trace: null, input: null, error: `Unknown algorithm: ${id}` });
      return;
    }
    const seededInput = algorithm.generateInput(seed);
    // A link's input is an overlay on its own seed, not a replacement for it: the keys it names
    // win, and a key it leaves out comes from the seed sitting beside it in the URL. Every link
    // this app writes carries a whole input, so this only fires for one hand-edited or left over
    // from an older shape of the page — which used to reach `run` with a hole in it.
    const input = override === undefined ? seededInput : completeInput(seededInput, override);
    const first = runSafely(algorithm, input, { trusted: override === undefined });
    // A link whose input the page will not accept still opens the page: the seed is in the URL
    // beside it and reproduces something runnable, which is a better answer than an empty canvas
    // and a message. The message stays, so it is clear that what is drawn is not what was linked.
    if (first.trace === null && override !== undefined) {
      const seeded = seededInput;
      const fallback = runSafely(algorithm, seeded, { trusted: true });
      if (fallback.trace) {
        get().controller.load(fallback.trace);
        set({
          algorithm,
          seed,
          input: seeded,
          trace: fallback.trace,
          error: `${first.error ?? 'That input could not be used.'} Showing the seeded input instead.`,
        });
        return;
      }
    }
    if (first.trace) get().controller.load(first.trace);
    set({ algorithm, seed, input, trace: first.trace, error: first.error });
  },
}));
