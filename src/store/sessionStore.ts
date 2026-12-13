import { create } from 'zustand';
import { loadAlgorithm } from '@/algorithms/load';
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
  select: (id: string, seed?: number) => Promise<void>;
  /** New random input for the current algorithm. */
  regenerate: () => void;
  /** Replace the input (from the input panel) and re-run. */
  setInput: (input: unknown) => void;
  /** Load an algorithm at a given seed, with an optional hand-edited input, even if it is already selected. */
  restore: (id: string, seed: number, input?: unknown) => Promise<void>;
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

/**
 * Which page the reader is actually on, while a chunk is in flight.
 *
 * An implementation now arrives over the network, so two navigations can be in the air at once and
 * the slower one can land second. Without this, opening A and then B while A's chunk is still
 * coming leaves the page showing B's title over A's drawing. Module-level rather than a store
 * field because it is not state anything renders — nothing should re-render when it changes.
 */
let wanted = 0;

/**
 * The page's implementation, or null having already said why.
 *
 * An unknown id and a chunk that would not load are the same thing to a reader — the page cannot
 * be drawn — so both land in the `error` the band already shows, and neither throws into a store
 * action nobody awaits. A failed load is not remembered: `loadAlgorithm` evicts it, so pressing
 * the link again retries rather than reporting the old failure.
 */
async function pageOrError(
  id: string,
  set: (partial: Partial<SessionState>) => void,
): Promise<AlgorithmMeta | null> {
  const pending = loadAlgorithm(id);
  if (pending === undefined) {
    set({ algorithm: null, trace: null, input: null, error: `Unknown algorithm: ${id}` });
    return null;
  }
  try {
    return await pending;
  } catch {
    set({ algorithm: null, trace: null, input: null, error: `Could not load ${id}.` });
    return null;
  }
}

export const useSessionStore = create<SessionState>((set, get) => ({
  algorithm: null,
  seed: 1,
  input: null,
  trace: null,
  error: null,
  controller: new PlaybackController(),

  async select(id, seed = randomSeed()) {
    // Above the await, deliberately: a page already on screen at this seed must not start a
    // fetch, so a repeat navigation stays as free as it was when everything was in the entry.
    const current = get();
    if (current.algorithm?.id === id && current.trace && current.seed === seed) return;
    const mine = ++wanted;
    const algorithm = await pageOrError(id, set);
    if (algorithm === null || mine !== wanted) return;
    const input = algorithm.generateInput(seed);
    const { trace, error } = runSafely(algorithm, input, { trusted: true });
    if (trace) get().controller.load(trace);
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

  async restore(id, seed, override) {
    const mine = ++wanted;
    const algorithm = await pageOrError(id, set);
    if (algorithm === null || mine !== wanted) return;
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
