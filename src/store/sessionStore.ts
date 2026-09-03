import { create } from 'zustand';
import { registry } from '@/algorithms';
import { PlaybackController } from '@/engine/playback';
import { randomSeed } from '@/engine/random';
import type { AlgorithmMeta } from '@/engine/registry';
import type { Trace } from '@/engine/trace';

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

function runSafely(
  algorithm: AlgorithmMeta,
  input: unknown,
): { trace: Trace | null; error: string | null } {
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
    if (current.algorithm?.id === id && current.trace) return;
    const input = algorithm.generateInput(seed);
    const { trace, error } = runSafely(algorithm, input);
    if (trace) current.controller.load(trace);
    set({ algorithm, seed, input, trace, error });
  },

  regenerate() {
    const { algorithm, controller } = get();
    if (!algorithm) return;
    const seed = randomSeed();
    const input = algorithm.generateInput(seed);
    const { trace, error } = runSafely(algorithm, input);
    if (trace) controller.load(trace);
    set({ seed, input, trace, error });
  },

  setInput(input) {
    const { algorithm, controller } = get();
    if (!algorithm) return;
    const { trace, error } = runSafely(algorithm, input);
    if (trace) controller.load(trace);
    set({ input, trace, error });
  },

  restore(id, seed, override) {
    const algorithm = registry.byId(id);
    if (!algorithm) {
      set({ algorithm: null, trace: null, input: null, error: `Unknown algorithm: ${id}` });
      return;
    }
    const input = override ?? algorithm.generateInput(seed);
    const { trace, error } = runSafely(algorithm, input);
    if (trace) get().controller.load(trace);
    set({ algorithm, seed, input, trace, error });
  },
}));
