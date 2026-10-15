import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  crosses,
  generateSegments,
  meetingPoint,
  segmentCount,
  segmentSchema,
  segPos,
  type Segment,
  type SegmentInput,
} from './segmentInput';

const source = `function sweep(segments: Segment[]): Pair[] {
  const events = endpoints(segments).sort(byX);
  const status: Segment[] = [];
  const found: Pair[] = [];
  while (events.length > 0) {
    const e = events.shift();
    if (e.kind === 'left') {
      insertByHeight(status, e.segment, e.x);
      check(above(status, e.segment), e.segment);
      check(e.segment, below(status, e.segment));
    } else if (e.kind === 'right') {
      check(above(status, e.segment), below(status, e.segment));
      remove(status, e.segment);
    } else {
      found.push(e.pair);
      swap(status, e.pair);
      check(above(status, e.pair.upper), e.pair.upper);
      check(e.pair.lower, below(status, e.pair.lower));
    }
  }
  return found;
}
`;

type EventKind = 'left' | 'right' | 'cross';

interface SweepEvent {
  x: number;
  kind: EventKind;
  /** The segment, for an endpoint event; the two segments, for a crossing. */
  ids: string[];
}

const pairKey = (a: string, b: string): string => [a, b].sort().join('×');

export const segmentIntersection = defineAlgorithm({
  id: 'segment-intersection',
  name: 'Line segment intersection (sweep line)',
  category: 'geometry',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n log n)', average: 'O((n + k)²)', worst: 'O((n + k)²)' },
    space: 'O(n + k)',
  },
  tags: ['sweep-line', 'geometry', 'events', 'orientation-test'],
  source: { ts: source },
  inputSchema: segmentSchema,
  generateInput: (seed) => ({ segments: 5 + (seed % 4) }),
  run(input: SegmentInput) {
    const n = segmentCount(input);
    // The arrangement is derived from the count, as the hull pages derive their points: the
    // schema carries a number, not twenty-four coordinates, and every count draws a different set.
    const list = generateSegments(n, n);
    const byId = new Map(list.map((s) => [s.id, s]));
    const seg = (id: string): Segment => byId.get(id) ?? list[0] ?? FALLBACK_SEGMENT;

    // Both endpoints of a segment carry its letter, so the pair joined by an edge reads as one
    // named segment rather than as two anonymous points.
    const t = GraphTracer.fromSpec({
      directed: false,
      weighted: false,
      nodes: list.flatMap((s) => [
        { id: `${s.id}L`, label: s.id, pos: segPos(s.a) },
        { id: `${s.id}R`, label: s.id, pos: segPos(s.b) },
      ]),
      edges: list.map((s) => ({ from: `${s.id}L`, to: `${s.id}R` })),
    });
    const edgeOf = new Map(list.map((s, i) => [s.id, `e${String(i)}`]));
    const edge = (id: string): string => edgeOf.get(id) ?? '';

    const yAt = (s: Segment, x: number): number =>
      s.a.y + ((x - s.a.x) * (s.b.y - s.a.y)) / (s.b.x - s.a.x);

    const events: SweepEvent[] = list
      .flatMap((s): SweepEvent[] => [
        { x: s.a.x, kind: 'left', ids: [s.id] },
        { x: s.b.x, kind: 'right', ids: [s.id] },
      ])
      .sort((p, q) => p.x - q.x);
    const queued = new Set<string>();
    const status: string[] = [];
    const found: string[] = [];
    let comparisons = 0;
    let sweepX = 0;
    // Every marker has to be re-sent on each crossing: a highlight group replaces the last one
    // of its style, so highlighting only the newest leaves every earlier crossing unmarked.
    const marks: string[] = [];

    const showStatus = (): void => {
      t.auxiliary('sweep line', 'array', [...status]);
    };
    const showActive = (): void => {
      t.highlightEdge(status.map(edge), 'path');
    };

    const check = (
      a: string | undefined,
      b: string | undefined,
      why: string,
      line: number,
    ): void => {
      if (a === undefined || b === undefined) return;
      comparisons++;
      const key = pairKey(a, b);
      const meet = crosses(seg(a), seg(b));
      const at = meet ? meetingPoint(seg(a), seg(b)) : { x: 0, y: 0 };
      t.line(line)
        .say(
          `${a} and ${b} are neighbours on the sweep line ${why}. ` +
            (meet
              ? at.x > sweepX
                ? `They cross ahead, at x ≈ ${at.x.toFixed(1)}.`
                : `They cross behind the line; that crossing is already known.`
              : `They never cross.`),
        )
        .highlightEdge([edge(a), edge(b)], 'compare');
      if (!meet || at.x <= sweepX || queued.has(key)) return;
      queued.add(key);
      const where = events.findIndex((e) => e.x > at.x);
      const event: SweepEvent = { x: at.x, kind: 'cross', ids: [a, b] };
      if (where === -1) events.push(event);
      else events.splice(where, 0, event);
    };

    const insert = (id: string): void => {
      const at = status.findIndex((other) => yAt(seg(other), sweepX) > yAt(seg(id), sweepX));
      if (at === -1) status.push(id);
      else status.splice(at, 0, id);
    };

    t.line(3)
      .say(
        `${plural(n, 'segment')}. Sweep a vertical line left to right and keep only the segments ` +
          `it is currently crossing, in height order. Two segments can only cross where they are ` +
          `neighbours in that order, so those are the only pairs worth testing.`,
      )
      .note('setup');
    showStatus();

    while (events.length > 0) {
      const e = events.shift();
      if (!e) break;
      sweepX = e.x;
      const [first, second] = e.ids;
      if (first === undefined) continue;
      if (e.kind === 'left') {
        t.line(8)
          .say(`x = ${String(sweepX)}: ${first} begins.`)
          .highlightNode([`${first}L`], 'active');
        insert(first);
        showStatus();
        showActive();
        const at = status.indexOf(first);
        check(status[at - 1], first, 'as it arrives', 9);
        check(first, status[at + 1], 'as it arrives', 10);
      } else if (e.kind === 'right') {
        const at = status.indexOf(first);
        // Read the two neighbours once, before the splice, and hand the same pair to both the
        // sentence and `check`: at an end of the height order one side is missing, and then the
        // segment's leaving joins nothing.
        const beside = status[at - 1];
        const other = status[at + 1];
        t.line(12)
          .say(
            beside !== undefined && other !== undefined
              ? `x = ${String(sweepX)}: ${first} ends, so ${beside} and ${other} — the two it ` +
                  `sat between — become neighbours.`
              : `x = ${String(sweepX)}: ${first} ends. Nothing sat on one side of it, so its ` +
                  `leaving brings no new pair together.`,
          )
          .highlightNode([`${first}R`], 'active');
        check(beside, other, 'once the segment between them has gone', 12);
        status.splice(at, 1);
        showStatus();
        showActive();
      } else if (second !== undefined) {
        found.push(pairKey(first, second));
        const at = meetingPoint(seg(first), seg(second));
        const id = `x${String(marks.length + 1)}`;
        t.line(15)
          .say(
            `x ≈ ${sweepX.toFixed(1)}: ${first} and ${second} cross. Past the crossing they have ` +
              `swapped places on the line, which gives each a new neighbour to test.`,
          )
          .addNode(id, `×${String(marks.length + 1)}`, segPos(at));
        marks.push(id);
        t.highlightNode([...marks], 'error');
        const i = status.indexOf(first);
        const j = status.indexOf(second);
        if (i !== -1 && j !== -1) {
          status[i] = second;
          status[j] = first;
        }
        showStatus();
        showActive();
        const lo = Math.min(i, j);
        const hi = Math.max(i, j);
        check(status[lo - 1], status[lo], 'after the swap', 17);
        check(status[hi], status[hi + 1], 'after the swap', 18);
      }
    }

    t.highlightEdge([], 'compare');
    t.highlightEdge([], 'path');
    t.highlightNode([], 'active');
    const pairs = (n * (n - 1)) / 2;
    t.line(21)
      .say(
        `${plural(found.length, 'crossing')}: ${found.sort().join(', ')}. ` +
          `${plural(comparisons, 'pair')} tested against the ${String(pairs)} an ` +
          `every-against-every check would make — ` +
          (comparisons < pairs
            ? `fewer, because only neighbours on the line can meet.`
            : `more, and that is the honest answer at this size: the sweep does work per ` +
              `crossing as well as per endpoint, and with ${String(found.length)} crossings ` +
              `among ${String(n)} segments there is almost nothing to skip. Its advantage is ` +
              `over n², and it only shows once crossings are rare.`),
      )
      .highlightEdge([...new Set(found.flatMap((p) => p.split('×')))].map(edge), 'found');
    t.auxiliary('cost', 'map', {
      crossings: found.length,
      tested: comparisons,
      'every pair': pairs,
    });
    return t.finish();
  },
});

const FALLBACK_SEGMENT: Segment = { id: 'a', a: { x: 0, y: 0 }, b: { x: 1, y: 1 } };
