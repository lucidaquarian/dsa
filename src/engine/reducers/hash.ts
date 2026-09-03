import type { HashEntry, HashEvent, HashMode, HashSnapshot } from '../trace';

export function createHashSnapshot(capacity: number, mode: HashMode = 'chaining'): HashSnapshot {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError('Hash table capacity must be a positive integer');
  }
  return {
    mode,
    capacity,
    buckets: Array.from({ length: capacity }, () => []),
    tombstones: Array.from({ length: capacity }, () => false),
    size: 0,
    highlights: [],
    entryHighlights: [],
    pointers: {},
    auxiliary: {},
  };
}

function assertSlot(state: HashSnapshot, slot: number): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= state.capacity) {
    throw new RangeError(`Slot ${slot} out of bounds for capacity ${state.capacity}`);
  }
}

/** Where a key lives, or null. */
export function locate(state: HashSnapshot, key: string): { slot: number; index: number } | null {
  for (const [slot, chain] of state.buckets.entries()) {
    const index = chain.findIndex((e) => e.key === key);
    if (index >= 0) return { slot, index };
  }
  return null;
}

function withBucket(state: HashSnapshot, slot: number, chain: HashEntry[]): HashEntry[][] {
  return state.buckets.map((b, i) => (i === slot ? chain : b));
}

/** Pure reducer: returns a new snapshot, never mutates the input. */
export function applyHashEvent(state: HashSnapshot, event: HashEvent): HashSnapshot {
  switch (event.type) {
    case 'insert': {
      assertSlot(state, event.slot);
      if (locate(state, event.key))
        throw new RangeError(`Key ${event.key} is already in the table`);
      const chain = state.buckets[event.slot] ?? [];
      if (state.mode === 'open' && chain.length > 0) {
        throw new RangeError(`Slot ${event.slot} is occupied`);
      }
      const entry: HashEntry = { key: event.key, value: event.value ?? null };
      const tombstones = state.tombstones.map((t, i) => (i === event.slot ? false : t));
      return {
        ...state,
        buckets: withBucket(state, event.slot, [...chain, entry]),
        tombstones,
        size: state.size + 1,
      };
    }
    case 'remove': {
      assertSlot(state, event.slot);
      const chain = state.buckets[event.slot] ?? [];
      if (!chain.some((e) => e.key === event.key)) {
        throw new RangeError(`Key ${event.key} is not in slot ${event.slot}`);
      }
      const tombstones =
        state.mode === 'open'
          ? state.tombstones.map((t, i) => (i === event.slot ? true : t))
          : state.tombstones;
      return {
        ...state,
        buckets: withBucket(
          state,
          event.slot,
          chain.filter((e) => e.key !== event.key),
        ),
        tombstones,
        size: state.size - 1,
        entryHighlights: state.entryHighlights
          .map((h) => ({ ...h, keys: h.keys.filter((k) => k !== event.key) }))
          .filter((h) => h.keys.length > 0),
      };
    }
    case 'setValue': {
      assertSlot(state, event.slot);
      const chain = state.buckets[event.slot] ?? [];
      if (!chain.some((e) => e.key === event.key)) {
        throw new RangeError(`Key ${event.key} is not in slot ${event.slot}`);
      }
      return {
        ...state,
        buckets: withBucket(
          state,
          event.slot,
          chain.map((e) => (e.key === event.key ? { ...e, value: event.value } : e)),
        ),
      };
    }
    case 'probe': {
      for (const s of event.slots) assertSlot(state, s);
      return state;
    }
    case 'highlightSlot': {
      for (const s of event.slots) assertSlot(state, s);
      return {
        ...state,
        highlights: state.highlights
          .filter((h) => h.style !== event.style)
          .concat({ slots: [...event.slots], style: event.style }),
      };
    }
    case 'highlightEntry':
      return {
        ...state,
        entryHighlights: state.entryHighlights
          .filter((h) => h.style !== event.style)
          .concat({ keys: [...event.keys], style: event.style }),
      };
    case 'pointer': {
      if (event.slot === null) {
        return {
          ...state,
          pointers: Object.fromEntries(
            Object.entries(state.pointers).filter(([name]) => name !== event.name),
          ),
        };
      }
      assertSlot(state, event.slot);
      return { ...state, pointers: { ...state.pointers, [event.name]: event.slot } };
    }
    case 'resize':
      return { ...createHashSnapshot(event.capacity, state.mode), auxiliary: state.auxiliary };
    case 'auxiliary':
      return {
        ...state,
        auxiliary: { ...state.auxiliary, [event.name]: { kind: event.kind, state: event.state } },
      };
    case 'note':
      return state;
    case 'clear':
      return { ...state, highlights: [], entryHighlights: [], pointers: {} };
  }
}
