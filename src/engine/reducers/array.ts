import type { ArrayEvent, ArrayMode, ArraySnapshot } from '../trace';

export interface ArrayOptions {
  mode?: ArrayMode;
}

export function createArraySnapshot(
  values: readonly number[],
  options: ArrayOptions = {},
): ArraySnapshot {
  return {
    mode: options.mode ?? 'bars',
    window: null,
    windowHighlights: [],
    elements: values.map((value, i) => ({ id: `e${i}`, value })),
    nextId: values.length,
    aux: null,
    pointers: {},
    ranges: {},
    sorted: [],
    highlights: [],
    auxiliary: {},
  };
}

function assertCodePoint(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 0x10ffff) {
    throw new RangeError(`${value} is not a code point`);
  }
}

function assertIndex(state: ArraySnapshot, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= state.elements.length) {
    throw new RangeError(`Array index ${index} out of bounds (length ${state.elements.length})`);
  }
}

/** Pure reducer: returns a new snapshot, never mutates the input. */
export function applyArrayEvent(state: ArraySnapshot, event: ArrayEvent): ArraySnapshot {
  switch (event.type) {
    case 'compare': {
      const [a, b] = event.indices;
      assertIndex(state, a);
      assertIndex(state, b);
      return state;
    }
    case 'swap': {
      const [a, b] = event.indices;
      assertIndex(state, a);
      assertIndex(state, b);
      if (a === b) return state;
      const elements = state.elements.slice();
      const ea = elements[a];
      const eb = elements[b];
      if (!ea || !eb) return state;
      elements[a] = eb;
      elements[b] = ea;
      return { ...state, elements };
    }
    case 'set': {
      assertIndex(state, event.index);
      if (state.mode === 'chars') assertCodePoint(event.value);
      const elements = state.elements.slice();
      const existing = elements[event.index];
      if (!existing) return state;
      elements[event.index] = { id: existing.id, value: event.value };
      return { ...state, elements };
    }
    case 'highlight': {
      for (const i of event.indices) assertIndex(state, i);
      const highlights = state.highlights
        .filter((h) => h.style !== event.style)
        .concat({ indices: event.indices.slice(), style: event.style });
      return { ...state, highlights };
    }
    case 'markSorted': {
      for (const i of event.indices) assertIndex(state, i);
      const sorted = Array.from(new Set([...state.sorted, ...event.indices])).sort((x, y) => x - y);
      return { ...state, sorted };
    }
    case 'pointer': {
      if (event.index === null) {
        const pointers = Object.fromEntries(
          Object.entries(state.pointers).filter(([name]) => name !== event.name),
        );
        return { ...state, pointers };
      }
      assertIndex(state, event.index);
      return { ...state, pointers: { ...state.pointers, [event.name]: event.index } };
    }
    case 'range': {
      assertIndex(state, event.from);
      assertIndex(state, event.to);
      if (event.from > event.to) {
        throw new RangeError(`Range ${event.name} has from (${event.from}) > to (${event.to})`);
      }
      return { ...state, ranges: { ...state.ranges, [event.name]: [event.from, event.to] } };
    }
    case 'aux':
      return { ...state, aux: event.values ? event.values.slice() : null };
    case 'window': {
      if (event.values === null) return { ...state, window: null, windowHighlights: [] };
      const lo = Math.min(0, 1 - event.values.length);
      const hi = state.elements.length;
      if (!Number.isInteger(event.offset) || event.offset < lo || event.offset > hi) {
        throw new RangeError(`Window offset ${event.offset} must be an integer in [${lo}, ${hi}]`);
      }
      for (const v of event.values) assertCodePoint(v);
      return { ...state, window: { values: event.values.slice(), offset: event.offset } };
    }
    case 'highlightWindow': {
      const len = state.window?.values.length ?? 0;
      for (const i of event.indices) {
        if (!Number.isInteger(i) || i < 0 || i >= len) {
          throw new RangeError(`Window index ${i} out of bounds (length ${len})`);
        }
      }
      return {
        ...state,
        windowHighlights: state.windowHighlights
          .filter((h) => h.style !== event.style)
          .concat({ indices: event.indices.slice(), style: event.style }),
      };
    }
    case 'append':
      return {
        ...state,
        elements: [...state.elements, { id: `e${state.nextId}`, value: event.value }],
        nextId: state.nextId + 1,
      };
    case 'removeLast': {
      if (state.elements.length === 0) throw new RangeError('removeLast on an empty array');
      const lastIndex = state.elements.length - 1;
      return {
        ...state,
        elements: state.elements.slice(0, -1),
        sorted: state.sorted.filter((i) => i !== lastIndex),
        pointers: Object.fromEntries(
          Object.entries(state.pointers).filter(([, i]) => i !== lastIndex),
        ),
        highlights: state.highlights
          .map((h) => ({ ...h, indices: h.indices.filter((i) => i !== lastIndex) }))
          .filter((h) => h.indices.length > 0),
        ranges: Object.fromEntries(
          Object.entries(state.ranges).filter(
            ([, [from, to]]) => from < lastIndex && to < lastIndex,
          ),
        ),
      };
    }
    case 'auxiliary':
      return {
        ...state,
        auxiliary: { ...state.auxiliary, [event.name]: { kind: event.kind, state: event.state } },
      };
    case 'note':
      return state;
    case 'clear':
      return { ...state, highlights: [], ranges: {}, pointers: {}, windowHighlights: [] };
  }
}
