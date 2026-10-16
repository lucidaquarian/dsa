import { plural } from '@/engine/describe';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { gridFromCells } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellValue, EventMap, PanelEvent } from '@/engine/trace';
import {
  buildSuffixAutomaton,
  distinctFromAutomaton,
  transitionCount,
  walk,
  type SuffixAutomaton,
} from './suffixAutomatonShared';
import {
  allSubstrings,
  cleanText,
  generateAutomatonInput,
  MAX_QUERY,
  suffixTextSchema,
  type SuffixTextInput,
} from './suffixStructuresInput';

const source = `function extend(sa, c) {                     // one more character of the text
  const cur = sa.add(sa.len[sa.last] + 1);   // a state for the whole prefix so far
  let p = sa.last;
  while (p !== -1 && !sa.next[p][c]) {       // every suffix with no way out on c
    sa.next[p][c] = cur;
    p = sa.link[p];
  }
  if (p === -1) sa.link[cur] = 0;            // ran off the root: link there
  else {
    const q = sa.next[p][c];
    if (sa.len[p] + 1 === sa.len[q]) sa.link[cur] = q;  // q is already the class wanted
    else {
      const clone = sa.add(sa.len[p] + 1);   // q holds too much: split the class
      sa.next[clone] = { ...sa.next[q] };
      sa.link[clone] = sa.link[q];
      while (p !== -1 && sa.next[p][c] === q) {
        sa.next[p][c] = clone;               // the short suffixes go to the clone
        p = sa.link[p];
      }
      sa.link[q] = clone;
      sa.link[cur] = clone;
    }
  }
  sa.last = cur;
}

function accepts(sa, q) {                    // is q a substring of the text?
  let at = 0;
  for (const c of q) {
    at = sa.next[at][c];
    if (at === undefined) return false;      // no transition: not a substring
  }
  return true;
}

const distinct = (sa) =>                     // how many substrings it accepts
  sa.states().reduce((n, v) => n + sa.len[v] - sa.len[sa.link[v]], 0);
`;

const DAG = 'states';
const TABLE = 'table';
const dag = (event: EventMap['graph']): PanelEvent => ({ name: DAG, kind: 'graph', event });
const table = (event: EventMap['grid']): PanelEvent => ({ name: TABLE, kind: 'grid', event });

const stateId = (state: number): string => `q${state}`;
const goId = (from: number, c: string): string => `g:${from}:${c}`;
const linkId = (state: number): string => `s:${state}`;

interface XY {
  x: number;
  y: number;
}

/**
 * Left to right by `len`, the length of the longest string reaching a state, in two rows: the
 * states each prefix created along the top, and the states that exist only because a class was
 * split along the bottom. That says something — the top row is the text read left to right and
 * the bottom row is what the splits cost — and it keeps the two kinds of state apart instead of
 * piling every singleton column on one line, where a transition spanning three columns is drawn
 * straight through the state between its ends. Each row sags on a shallow parabola, so no three
 * states in a row are collinear either.
 */
export function layoutAutomaton(automaton: SuffixAutomaton): Map<number, XY> {
  const deepest = Math.max(1, ...automaton.states.map((s) => s.len));
  const clones = new Set(automaton.clones);
  const groups = new Map<string, number[]>();
  automaton.states.forEach((state, id) => {
    const key = `${clones.has(id) ? 1 : 0}:${state.len}`;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  });
  const out = new Map<number, XY>();
  for (const [key, ids] of groups) {
    const cloned = key.startsWith('1');
    ids.forEach((id, j) => {
      const len = automaton.states[id]?.len ?? 0;
      const u = len / deepest;
      const bow = 4 * u * (1 - u);
      // A pronounced arc, not a straight row: the prefix chain runs the whole width, so a
      // transition that skips three states would otherwise be drawn over the states it skips.
      const base = cloned ? 0.88 - bow * 0.16 : 0.16 + bow * 0.34;
      const y = base + (j - (ids.length - 1) / 2) * 0.15;
      out.set(id, { x: 0.07 + u * 0.86, y: Math.min(0.92, Math.max(0.08, y)) });
    });
  }
  return out;
}

/** The shortest string over the text's own letters that the automaton refuses. */
export function shortestRejected(text: string, alphabet: readonly string[]): string {
  const inside = allSubstrings(text);
  let frontier = [''];
  for (let length = 1; length <= 4; length++) {
    const next: string[] = [];
    for (const prefix of frontier)
      for (const c of alphabet) {
        const candidate = prefix + c;
        if (!inside.has(candidate)) return candidate;
        next.push(candidate);
      }
    frontier = next;
  }
  return '';
}

export const suffixAutomaton = defineAlgorithm({
  id: 'suffix-automaton',
  name: 'Suffix automaton',
  category: 'string',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n log |Σ|)' },
    space: 'O(n)',
  },
  tags: ['suffix-automaton', 'dawg', 'substring', 'suffix-links', 'online'],
  source: { ts: source },
  inputSchema: suffixTextSchema('banana', 'an', 'Substring to test'),
  generateInput: generateAutomatonInput,
  run(input: SuffixTextInput) {
    const text = cleanText(input.text);
    const query = cleanText(input.query, MAX_QUERY);
    const automaton = buildSuffixAutomaton(text);
    const positions = layoutAutomaton(automaton);
    const alphabet = [...new Set(Array.from(text))].sort();
    // A state per column and a row per thing worth knowing about it, rather than the other way
    // round. The panel under the drawing is wide and short, and a table of fifteen rows overflows
    // it on a phone while five rows of fifteen columns fit; two-character row labels also survive
    // the 22px gutter, which "len" and "link" would not.
    const rows = ['ln', 'lk', ...alphabet];
    const stateColumns = Math.max(1, automaton.states.length);

    const t = CompositeTracer.of(
      [
        {
          name: DAG,
          kind: 'graph',
          title: 'States, transitions and suffix links',
          state: createGraphSnapshot({
            directed: true,
            weighted: false,
            nodes: [{ id: stateId(0), label: '0', pos: positions.get(0) ?? { x: 0.07, y: 0.5 } }],
            edges: [],
          }),
        },
        {
          name: TABLE,
          kind: 'grid',
          title: 'Transition table',
          state: gridFromCells(
            rows.map((): CellValue[] => Array.from({ length: stateColumns }, () => null)),
            {
              rowLabels: rows,
              colLabels: Array.from({ length: stateColumns }, (_, i) => String(i)),
            },
          ),
        },
      ],
      // Column, not row: the DAG is wide and shallow, and half a canvas leaves it a smudge.
      { weights: [3, 2], direction: 'column' },
    );

    const row = (key: string): number => Math.max(0, rows.indexOf(key));
    const writeState = (id: number): void => {
      const state = automaton.states[id];
      if (!state) return;
      t.panels(table({ type: 'setCell', row: row('ln'), col: id, value: state.len }));
    };
    const writeLink = (id: number, link: number): void => {
      t.panels(table({ type: 'setCell', row: row('lk'), col: id, value: link < 0 ? '-' : link }));
    };
    const writeGo = (from: number, c: string, to: number): void => {
      t.panels(table({ type: 'setCell', row: row(c), col: from, value: to }));
    };

    const result: Record<string, string | number> = {};
    if (text.length === 0) {
      t.line(2)
        .say('An empty text has no substrings, so the automaton is the start state on its own.')
        .auxiliary('automaton', 'map', { states: 1, transitions: 0 });
      return t.finish();
    }

    writeState(0);
    writeLink(0, -1);
    // Three phases for the scrubber: the automaton is built from the text, then read twice —
    // once with a string it should accept, once with one it must refuse. Each note stands on its
    // own rather than closing the chain that introduces its phase, because a note is an emit: a
    // chained one takes the line and the sentence for itself and leaves the step that draws the
    // change silent.
    //
    // Both read-outs are conditional, and on one text they drop out together: one letter
    // repeated four times or more with an empty query field. There is nothing to read when the
    // field is empty, and `shortestRejected` searches only to length 4, so over a one-letter
    // alphabet every candidate is already a substring and it returns '' — the condition the
    // comment above `rejected` describes. 'build' is then the only note, so a full 61-step run
    // draws a plain axis. Accepted rather than guarded: it takes both degenerate choices at
    // once, and a guard would have to invent a phase to replace the two that are missing.
    t.phase('build');
    t.line(1)
      .say(
        `The automaton is built one character at a time, left to right. State 0 is the start, ` +
          'and after every character the machine accepts exactly the substrings of the text read ' +
          'so far. A state stands for a set of strings, not a single one: all the strings that ' +
          'end in the same places. The table takes a column per state: ln is the length of the ' +
          'longest string reaching it, lk is its suffix link, and the rest is one row per letter.',
      )
      .auxiliary('automaton', 'map', { ...result });

    // Only the drawn state changes here; every number comes from the shared construction so the
    // page and the tests are looking at the same automaton.
    const links = new Map<number, number>();
    const goEdges = new Set<string>();
    const drawnLinks: string[] = [];

    const redrawLinks = (): void => {
      t.panels(dag({ type: 'highlightEdge', ids: [...drawnLinks], style: 'path' }));
    };
    const setLink = (from: number, to: number): void => {
      const existing = links.get(from);
      if (existing !== undefined) {
        t.panels(dag({ type: 'removeEdge', id: linkId(from) }));
        const gone = drawnLinks.indexOf(linkId(from));
        if (gone >= 0) drawnLinks.splice(gone, 1);
      }
      links.set(from, to);
      t.panels(dag({ type: 'addEdge', id: linkId(from), from: stateId(from), to: stateId(to) }));
      drawnLinks.push(linkId(from));
      writeLink(from, to);
      redrawLinks();
    };
    const setGo = (from: number, c: string, to: number): void => {
      const id = goId(from, c);
      if (goEdges.has(id)) t.panels(dag({ type: 'removeEdge', id }));
      goEdges.add(id);
      t.panels(dag({ type: 'addEdge', id, from: stateId(from), to: stateId(to) }));
      writeGo(from, c, to);
    };

    for (const step of automaton.extensions) {
      t.line(2).say(
        `Reading '${step.c}' at position ${step.index}: the prefix "${text.slice(0, step.index + 1)}" ` +
          `needs a state of its own, so state ${step.cur} is added with len ${step.curLen}.`,
      );
      t.panels(
        dag({
          type: 'addNode',
          id: stateId(step.cur),
          label: String(step.cur),
          pos: positions.get(step.cur) ?? null,
        }),
      );
      writeState(step.cur);

      if (step.added.length > 0) {
        t.line(5).say(
          `Walking up the suffix links from the last state: ` +
            `${step.added.map((p) => `state ${p}`).join(', ')} had no way out on '${step.c}', so ` +
            `each of them gets one straight to ${step.cur}. Those are the suffixes of the new ` +
            'prefix that the automaton could not spell before.',
        );
        for (const p of step.added) setGo(p, step.c, step.cur);
      }

      if (step.stopped === -1) {
        t.line(8).say(
          `The walk ran off the top: every suffix, down to the empty string, needed the new ` +
            `transition. So state ${step.cur} links back to the start state.`,
        );
        setLink(step.cur, 0);
      } else if (step.clone === -1) {
        t.line(11).say(
          `State ${step.stopped} already had a transition on '${step.c}', to state ` +
            `${step.target}, and ${step.target}'s len is exactly one more than ` +
            `${step.stopped}'s. That means state ${step.target} stands for exactly the suffixes ` +
            `wanted and nothing longer, so ${step.cur} links to it — no new state needed.`,
        );
        setLink(step.cur, step.target);
      } else {
        t.line(13).say(
          `State ${step.stopped} already goes to state ${step.target} on '${step.c}', but ` +
            `${step.target} has len ${automaton.states[step.target]?.len ?? 0} where only ` +
            `${step.cloneLen} is wanted. Its strings do not all end in the same places any more, ` +
            `so the class splits: state ${step.clone} takes the short ones, with the same ` +
            `transitions and the same suffix link, and len ${step.cloneLen}. This split is the ` +
            'only place a state appears that no prefix asked for, and it is why the count stays ' +
            'linear instead of growing with the substrings.',
        );
        t.panels(
          dag({
            type: 'addNode',
            id: stateId(step.clone),
            label: String(step.clone),
            pos: positions.get(step.clone) ?? null,
          }),
        );
        writeState(step.clone);
        for (const [c, to] of step.cloneNext) setGo(step.clone, c, to);
        setLink(step.clone, step.cloneLink);
        if (step.redirected.length > 0) {
          t.line(17).say(
            `${step.redirected.map((p) => `State ${p}`).join(', ')} reached ${step.target} on ` +
              `'${step.c}' by a short string, so ${
                step.redirected.length === 1 ? 'its transition is' : 'their transitions are'
              } moved to the clone.`,
          );
          for (const p of step.redirected) setGo(p, step.c, step.clone);
        }
        t.line(20).say(
          `State ${step.target} keeps the long strings and now hangs off the clone, and the new ` +
            `state ${step.cur} links to the clone as well.`,
        );
        setLink(step.target, step.clone);
        setLink(step.cur, step.clone);
      }
    }

    const states = automaton.states.length;
    const transitions = transitionCount(automaton);
    const distinct = distinctFromAutomaton(automaton);
    result.states = states;
    result.transitions = transitions;
    result.substrings = distinct;
    // Reading a string is following transitions from the start, one character per step. Both of
    // these are pure, and the two rows they settle are published here rather than only inside
    // the two blocks below: with an empty query the first block is skipped, and on a text that
    // is one letter repeated four times or more there is no shortest rejected string either, so
    // the two rows were computed and then never shown — while the same empty query on another
    // text did show them.
    const accepted = walk(automaton, query);
    const rejected = shortestRejected(text, alphabet);
    result.query = query.length === 0 ? '(empty)' : query;
    result.verdict = accepted === -1 ? 'rejected' : 'accepted';

    t.line(37)
      .say(
        `Done. The text is ${plural(text.length, 'character')} long and the automaton has ` +
          `${plural(states, 'state')} and ${plural(transitions, 'transition')} — ` +
          `${automaton.clones.length === 0 ? 'no class had to be split' : `${plural(automaton.clones.length, 'class', 'classes')} had to be split`}. ` +
          `Between them those states accept ${plural(distinct, 'distinct substring')}, which is ` +
          `read straight off the suffix links: a state accepts every string longer than its ` +
          'link’s longest and no longer than its own, so the total is the sum of ' +
          `len[v] − len[link[v]]. That is the claim of the structure — a quadratic number of ` +
          'substrings recognised by a linear number of states, with the transitions shared.',
      )
      .auxiliary('automaton', 'map', { ...result });

    const readOut = (word: string, phase: string): number => {
      let at = 0;
      const seen = [stateId(0)];
      t.phase(phase);
      t.line(28)
        .say(
          `Reading "${word}" from the start state. Each character is one transition; nothing ` +
            'about the text is looked at again.',
        )
        .panels(dag({ type: 'highlightNode', ids: [...seen], style: 'active' }));
      for (const c of word) {
        const next = automaton.states[at]?.next.get(c);
        if (next === undefined) {
          t.line(31).say(
            `State ${at} has no transition on '${c}', so "${word}" is not a substring of ` +
              `"${text}". The machine stops the moment the string leaves the language.`,
          );
          t.panels(dag({ type: 'highlightNode', ids: [stateId(at)], style: 'error' }));
          return -1;
        }
        at = next;
        seen.push(stateId(at));
        t.line(30).say(`'${c}' takes it to state ${at}.`);
        t.panels(dag({ type: 'highlightNode', ids: [...seen], style: 'active' }));
      }
      return at;
    };

    if (query.length > 0) {
      const landed = readOut(query, 'query');
      t.line(33)
        .say(
          landed === -1
            ? `So "${query}" is rejected.`
            : `Every character had a transition, so "${query}" is a substring of "${text}" — the ` +
                `walk ended in state ${landed}. Any string that can be read from the start is a ` +
                'substring, which is the whole definition of the machine.',
        )
        .auxiliary('automaton', 'map', { ...result });
      if (landed !== -1)
        t.panels(dag({ type: 'highlightNode', ids: [stateId(landed)], style: 'found' }));
    }

    if (rejected.length > 0) {
      t.line(27).say(
        `And the other direction. "${rejected}" is the shortest string over the same letters ` +
          'that the text does not contain, so the automaton has to refuse it.',
      );
      t.panels(dag({ type: 'highlightNode', ids: [], style: 'active' }));
      readOut(rejected, 'rejected');
      result.rejects = rejected;
      t.line(31)
        .say(
          `Rejected, as it must be. The automaton accepts exactly the ` +
            `${plural(distinct, 'substring')} of "${text}" and nothing else.`,
        )
        .auxiliary('automaton', 'map', { ...result });
    }
    return t.finish();
  },
});
