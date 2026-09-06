/**
 * The suffix automaton (DAWG) built online, one character at a time, with a log of what each
 * extension did. The page narrates the log rather than running a second copy of the construction:
 * two copies drift, and only one of them would be under test.
 */

export interface SamState {
  /** Length of the longest string reaching this state. */
  len: number;
  /** Suffix link: the state of the longest proper suffix in a different class. -1 at the root. */
  link: number;
  /** Character to target state. */
  next: Map<string, number>;
}

/** What one call of `extend` did, in the order it did it. */
export interface SamExtension {
  /** The character appended, and where it sits in the text. */
  c: string;
  index: number;
  /** The state made for the whole prefix, and its length. */
  cur: number;
  curLen: number;
  /** States that had no transition on `c` and were given one straight to `cur`. */
  added: number[];
  /** Where the walk up the suffix links stopped, or -1 when it ran off the root. */
  stopped: number;
  /** The transition already found there, or -1 when the walk ran off the root. */
  target: number;
  /** The state split off `target`, or -1 when none was needed. */
  clone: number;
  /** The clone's length and the transitions it copied from `target`. */
  cloneLen: number;
  cloneNext: [string, number][];
  /** The clone's suffix link, taken over from `target`. */
  cloneLink: number;
  /** States whose transition on `c` was moved from `target` to the clone. */
  redirected: number[];
  /** Where `cur`'s suffix link ended up. */
  link: number;
}

export interface SuffixAutomaton {
  states: SamState[];
  extensions: SamExtension[];
  /** Ids of the states that exist only because a class had to be split. */
  clones: number[];
}

/**
 * The standard online construction. Each state is a set of end positions; appending a character
 * either extends every existing class or forces one of them to split, and the split is the only
 * place a state appears that no prefix created.
 */
export function buildSuffixAutomaton(text: string): SuffixAutomaton {
  const states: SamState[] = [{ len: 0, link: -1, next: new Map() }];
  const extensions: SamExtension[] = [];
  const clones: number[] = [];
  let last = 0;
  const chars = Array.from(text);
  for (let index = 0; index < chars.length; index++) {
    const c = chars[index] ?? '';
    const cur = states.length;
    const curLen = (states[last]?.len ?? 0) + 1;
    states.push({ len: curLen, link: -1, next: new Map() });
    const step: SamExtension = {
      c,
      index,
      cur,
      curLen,
      added: [],
      stopped: -1,
      target: -1,
      clone: -1,
      cloneLen: 0,
      cloneNext: [],
      cloneLink: -1,
      redirected: [],
      link: 0,
    };

    let p = last;
    while (p !== -1 && !(states[p]?.next.has(c) ?? false)) {
      states[p]?.next.set(c, cur);
      step.added.push(p);
      p = states[p]?.link ?? -1;
    }
    step.stopped = p;

    if (p === -1) {
      step.link = 0;
    } else {
      const q = states[p]?.next.get(c) ?? 0;
      step.target = q;
      if ((states[p]?.len ?? 0) + 1 === (states[q]?.len ?? 0)) {
        step.link = q;
      } else {
        // `q` holds strings of several lengths and only the short ones are suffixes of the new
        // prefix, so the class has to be cut in two. This is the only source of extra states.
        const clone = states.length;
        const cloneLen = (states[p]?.len ?? 0) + 1;
        const cloneNext: [string, number][] = [...(states[q]?.next ?? new Map<string, number>())];
        const cloneLink = states[q]?.link ?? -1;
        states.push({ len: cloneLen, link: cloneLink, next: new Map(cloneNext) });
        clones.push(clone);
        step.clone = clone;
        step.cloneLen = cloneLen;
        step.cloneNext = cloneNext;
        step.cloneLink = cloneLink;
        while (p !== -1 && states[p]?.next.get(c) === q) {
          states[p]?.next.set(c, clone);
          step.redirected.push(p);
          p = states[p]?.link ?? -1;
        }
        const target = states[q];
        if (target) target.link = clone;
        step.link = clone;
      }
    }
    const made = states[cur];
    if (made) made.link = step.link;
    extensions.push(step);
    last = cur;
  }
  return { states, extensions, clones };
}

/** Transitions in the whole automaton. */
export function transitionCount(automaton: SuffixAutomaton): number {
  return automaton.states.reduce((total, state) => total + state.next.size, 0);
}

/**
 * How many distinct substrings the automaton accepts, read off the suffix links: a state accepts
 * exactly the strings longer than its link's longest and no longer than its own.
 */
export function distinctFromAutomaton(automaton: SuffixAutomaton): number {
  let total = 0;
  for (let v = 1; v < automaton.states.length; v++) {
    const state = automaton.states[v];
    if (!state) continue;
    total += state.len - (automaton.states[state.link]?.len ?? 0);
  }
  return total;
}

/** Follows the transitions from the root; returns the state reached, or -1 when one is missing. */
export function walk(automaton: SuffixAutomaton, query: string): number {
  let at = 0;
  for (const c of query) {
    const next = automaton.states[at]?.next.get(c);
    if (next === undefined) return -1;
    at = next;
  }
  return at;
}
