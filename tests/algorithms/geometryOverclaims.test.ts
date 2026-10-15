import { describe, expect, it } from 'vitest';
import {
  closestPair,
  closestPairPoints,
  generateClosestPairInput,
} from '@/algorithms/geometry/closestPair';
import { grahamScan } from '@/algorithms/geometry/grahamScan';
import { jarvisMarch } from '@/algorithms/geometry/jarvisMarch';
import { segmentIntersection } from '@/algorithms/geometry/segmentIntersection';
import {
  bruteForceHull,
  cross,
  generateHullInput,
  hullPoints,
  labelFor,
  pointAt,
  samePoint,
  strictlyBetween,
  type HullInput,
  type Point,
} from '@/algorithms/geometry/points';
import { pointOf, squaredDistance, type SpatialInput } from '@/algorithms/geometry/spatial';
import { sourceLines } from '@/engine/registry';

/**
 * Geometry sentences that stated the strong predicate where the code only establishes the weak one.
 *
 * These pages compute the right answers — the hulls, the crossings and the closest pairs are all
 * checked against independent references by `geometry.test.ts` and `spatial.test.ts`. What was
 * wrong is one word in the sentence beside them. A cross product of zero says a point is ON the
 * ray, so "every point is left of p→q" is false of exactly the collinear case the step before it
 * had just explained; a pop fires on `turn <= 0`, which rules the point out as a corner and says
 * nothing about it being interior, a limit the closing tally of the same page inherits because it
 * counts those very points; a strip is filtered out of both halves, so "across the line"
 * is false of the same-half pairs the y-gap scan also measures; and a right-endpoint event names
 * "the two it sat between" at the end of the height order, where there is only one.
 *
 * The same overclaiming reaches the declared figures. Two pages quoted the bound of the algorithm
 * in the textbook rather than of the listing they ship: one re-sorts the strip inside every call,
 * which is O(n log² n) and is the pitfall its own explainer warns about, and one keeps the sweep
 * status in a plain array, where every event pays a linear splice and no log is earned anywhere.
 *
 * Three things about the shape, each of which a check that skipped it would pass for the wrong
 * reason:
 *
 * - The relation is recomputed from the coordinates, or read out of a different step of the same
 *   trace, never parsed back out of the sentence under test. The dividing line of a call comes
 *   from its own "Split at x" step; the two neighbours a departing segment names are compared
 *   against the sweep-line panel; d comes from the pair the halves returned, measured again.
 * - Both arms of every branch are counted and asserted non-empty, so a page that hard-coded
 *   either sentence fails on the other. Over the inputs the panels allow there are 185 straddling
 *   strip pairs and 107 same-half ones, 20 wrap steps with a collinear point and 138 without,
 *   and 20 boundary pops against 78 interior ones.
 * - The two bounds are pinned to the listing, not to the string. Each asserts which figure the
 *   structures on screen earn, so neither the declaration nor the method can drift alone.
 */

/** The index a page would label with this letter, so the tests read the pages' own naming. */
function indexOfLabel(count: number, letter: string): number {
  for (let index = 0; index < count; index++) if (labelFor(index) === letter) return index;
  throw new Error(`no point labelled ${letter} among ${count}`);
}

// ---------------------------------------------------------------------------
// Closest pair: which half the strip pair came from
// ---------------------------------------------------------------------------

const CLOSEST_PAIR_INPUTS: SpatialInput[] = [
  { points: 12, arrangement: 1 },
  ...Array.from({ length: 10 }, (_, i) => generateClosestPairInput(i + 1)),
  ...Array.from({ length: 30 }, (_, i) => ({ points: 12, arrangement: i + 1 })),
  ...Array.from({ length: 10 }, (_, i) => ({ points: 8, arrangement: i + 1 })),
];

interface StripPair {
  /** The two points the strip scan measured, by index into the page's point list. */
  a: number;
  b: number;
  /** The dividing line of the call that measured them, from that call's own split step. */
  lineX: number;
  /** The squared distance of the better of the two halves' answers: d², measured again here. */
  dSquared: number;
  message: string;
}

/**
 * Every strip measurement of one run, each carrying the call it belongs to. The call is
 * identified by its split step: "Both halves are done" closes the innermost split still open,
 * because the children have already run and taken their own splits off the stack.
 */
function stripPairs(input: SpatialInput): StripPair[] {
  const points = closestPairPoints(input);
  const pairs: StripPair[] = [];
  const openSplits: number[] = [];
  let lineX = Number.NaN;
  let dSquared = Number.NaN;
  for (const event of closestPair.run(input).events) {
    const message = event.message ?? '';
    const split = /^Split at x = (-?\d+)\./.exec(message);
    if (event.line === 9 && split) {
      openSplits.push(Number(split[1]));
      continue;
    }
    const halves =
      /^Both halves are done\. The closer of the two answers is ([A-Z])–([A-Z]) at/.exec(message);
    if (event.line === 12 && halves) {
      lineX = openSplits.pop() ?? Number.NaN;
      const a = indexOfLabel(points.length, halves[1] ?? '');
      const b = indexOfLabel(points.length, halves[2] ?? '');
      dSquared = squaredDistance(pointOf(points, a), pointOf(points, b));
      continue;
    }
    const measured = /([A-Z])–([A-Z]) is \d+\.\d+ apart\./.exec(message);
    if (event.line === 18 && measured) {
      pairs.push({
        a: indexOfLabel(points.length, measured[1] ?? ''),
        b: indexOfLabel(points.length, measured[2] ?? ''),
        lineX,
        dSquared,
        message,
      });
    }
  }
  return pairs;
}

describe('Closest pair: which half the strip pair came from', () => {
  it('says one point in each half exactly when the pair straddles the line', () => {
    let straddling = 0;
    let sameHalf = 0;
    for (const input of CLOSEST_PAIR_INPUTS) {
      const points = closestPairPoints(input);
      for (const pair of stripPairs(input)) {
        // Every point has a distinct x and the order is sorted by x, so this is exactly
        // membership of the left half; the single point at x === lineX opens the right one.
        const left = (index: number): boolean => pointOf(points, index).x < pair.lineX;
        const crossesLine = left(pair.a) !== left(pair.b);
        const where = `${JSON.stringify(input)} — ${pair.message}`;
        if (crossesLine) straddling++;
        else sameHalf++;
        expect(pair.message.startsWith('One point in each half'), where).toBe(crossesLine);
        expect(pair.message.startsWith('Both in the same half'), where).toBe(!crossesLine);
      }
    }
    expect(straddling).toBeGreaterThan(0);
    expect(sameHalf).toBeGreaterThan(0);
  });

  it('says a same-half pair cannot beat d, and is right that it cannot', () => {
    // A pair inside one half is at least that half's own answer, which is at least d, so it can
    // tie d but never beat it. That is what the same-half clause rests on, so both halves of the
    // row are checked: the relation, and that the page states it where it holds.
    let checked = 0;
    for (const input of CLOSEST_PAIR_INPUTS) {
      const points = closestPairPoints(input);
      for (const pair of stripPairs(input)) {
        const left = (index: number): boolean => pointOf(points, index).x < pair.lineX;
        if (left(pair.a) !== left(pair.b)) continue;
        checked++;
        const where = `${JSON.stringify(input)} — ${pair.message}`;
        expect(
          squaredDistance(pointOf(points, pair.a), pointOf(points, pair.b)),
          where,
        ).toBeGreaterThanOrEqual(pair.dSquared);
        expect(pair.message, where).toContain('cannot beat d');
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Closest pair: the bound the shown listing earns
// ---------------------------------------------------------------------------

/** The body of one top-level function of a displayed listing, up to its closing brace. */
function bodyOf(source: string, signature: string): string {
  const lines = sourceLines(source);
  const start = lines.findIndex((line) => line.startsWith(signature));
  expect(start, `the listing declares ${signature}`).toBeGreaterThanOrEqual(0);
  const end = lines.findIndex((line, index) => index > start && line === '}');
  return lines.slice(start, end === -1 ? lines.length : end).join('\n');
}

describe('Closest pair: the bound the shown listing earns', () => {
  it('declares the recurrence of its own strip handling, which re-sorts per call', () => {
    const { average, worst } = closestPair.complexity.time;
    if (bodyOf(closestPair.source.ts, 'function recurse(').includes('strip.sort(')) {
      // Sorting the strip inside every call makes the per-call work Θ(m log m), so the
      // recurrence is T(n) = 2T(n/2) + Θ(n log n) and not 2T(n/2) + Θ(n).
      expect([average, worst]).toEqual(['O(n log² n)', 'O(n log² n)']);
    } else {
      // Merging the two halves' y-orders instead keeps the per-call work linear.
      expect([average, worst]).toEqual(['O(n log n)', 'O(n log n)']);
    }
    // And the run sorts as often as the listing says it does, which is what makes the extra log
    // real rather than a reading of the formula: once per splitting call, Θ(n) of them.
    const sortsAndSplits = (input: SpatialInput): [number, number] => {
      let splitting = 0;
      let sorts = 0;
      for (const event of closestPair.run(input).events) {
        const message = event.message ?? '';
        const call = /^A call on (\d+) points?:/.exec(message);
        if (call && Number(call[1]) > 3) splitting++;
        if (message.includes('Sorted by y, because that is the direction')) sorts++;
      }
      return [sorts, splitting];
    };
    for (const input of CLOSEST_PAIR_INPUTS) {
      const [sorts, splitting] = sortsAndSplits(input);
      expect(sorts, JSON.stringify(input)).toBe(splitting);
      expect(splitting, JSON.stringify(input)).toBeGreaterThan(0);
    }
    // And it is many sorts, not one, by the size the panel opens on: six points split once,
    // twelve split three times. A merging implementation would sort no strip at all.
    expect(sortsAndSplits({ points: 6, arrangement: 1 })[0]).toBe(1);
    expect(sortsAndSplits({ points: 12, arrangement: 1 })[0]).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// The two hull pages that walk a turn test
// ---------------------------------------------------------------------------

const HULL_INPUTS: HullInput[] = [
  { points: 8, arrangement: 'scattered' },
  ...Array.from({ length: 8 }, (_, i) => generateHullInput(i)),
  ...['scattered', 'few on the hull', 'all on the hull', 'along an edge'].flatMap((arrangement) =>
    Array.from({ length: 6 }, (_, i) => ({ points: i + 5, arrangement })),
  ),
];

describe("Jarvis's march: the side the sweep actually rules out", () => {
  it('claims no more about the edge it found than that nothing lies right of it', () => {
    let withCollinear = 0;
    let withoutCollinear = 0;
    for (const input of HULL_INPUTS) {
      const points = hullPoints(input);
      for (const event of jarvisMarch.run(input).events) {
        const message = event.message ?? '';
        const found = /([A-Z])→([A-Z]), so ([A-Z]) is the next corner/.exec(message);
        if (event.line !== 12 || !found) continue;
        const from = indexOfLabel(points.length, found[1] ?? '');
        const to = indexOfLabel(points.length, found[2] ?? '');
        const p = pointAt(points, from);
        const q = pointAt(points, to);
        const sides = points
          .map((r, index) => (index === from || index === to ? 1 : cross(p, q, r)))
          .filter((_, index) => index !== from && index !== to);
        const where = `${JSON.stringify(input)} — ${message}`;
        // The loop replaces q on `turn < 0 || (turn === 0 && farther)`, so its postcondition is
        // that nothing is strictly right of p→q. That is weaker than strict leftness by exactly
        // the collinear case, and it is the invariant the sentence may state — so the sentence is
        // held to stating it, rather than screened for the one wording that got it wrong.
        expect(Math.min(...sides), where).toBeGreaterThanOrEqual(0);
        expect(message.startsWith('Nothing lies right of'), where).toBe(true);
        // A point on the ray is not left of it, so a claim about every point being left would be
        // false here. Both situations occur, so the opening is checked where the two differ.
        if (sides.some((side) => side === 0)) withCollinear++;
        else withoutCollinear++;
      }
    }
    expect(withCollinear).toBeGreaterThan(0);
    expect(withoutCollinear).toBeGreaterThan(0);
  });
});

type Place = 'corner' | 'edge' | 'interior';

/** Where a point sits relative to the hull the definition gives, which drops mid-edge points. */
function placeOf(points: readonly Point[], p: Point): Place {
  const hull = bruteForceHull(points);
  expect(hull.length, 'the arrangement has a hull to be a corner of').toBeGreaterThanOrEqual(3);
  if (hull.some((corner) => samePoint(corner, p))) return 'corner';
  const onEdge = hull.some((a, index) => {
    const b = pointAt(hull, (index + 1) % hull.length);
    return cross(a, b, p) === 0 && strictlyBetween(a, b, p);
  });
  return onEdge ? 'edge' : 'interior';
}

describe("Graham's scan: what a pop establishes about the point", () => {
  it('claims only that the popped point is no corner, and is right about that', () => {
    const places: Place[] = [];
    let zeroCrossBoundary = 0;
    let negativeCrossBoundary = 0;
    let talliesWithBoundary = 0;
    let talliesAllInterior = 0;
    for (const input of HULL_INPUTS) {
      const points = hullPoints(input);
      let turn = Number.NaN;
      let triple: string[] = [];
      // The places the pops dropped, in order, so the closing tally can be held to the same
      // ground its own pops stand on rather than to a fresh reading of the hull.
      const droppedPlaces: Place[] = [];
      let tally = '';
      let counted = Number.NaN;
      for (const event of grahamScan.run(input).events) {
        const message = event.message ?? '';
        const tested = /^([A-Z]) → ([A-Z]) → ([A-Z]) has cross product (−?\d+)\./.exec(message);
        if (event.line === 8 && tested) {
          triple = [tested[1] ?? '', tested[2] ?? '', tested[3] ?? ''];
          turn = Number((tested[4] ?? '0').replace('−', '-'));
          continue;
        }
        // Matched by its counts, not by its wording, so the old "left inside" tally is read
        // here too and fails the assertions below instead of going unnoticed.
        const closing = /^(\d+) corners?, and (\d+) points? left /.exec(message);
        if (event.line === 12 && closing) {
          tally = message;
          counted = Number(closing[2]);
          continue;
        }
        const popped = /^Pop ([A-Z]):/.exec(message);
        if (event.line !== 9 || !popped) continue;
        const where = `${JSON.stringify(input)} — ${message}`;
        // The pop belongs to the turn test printed immediately before it, so the three letters
        // come from that step rather than from the sentence being checked.
        expect(popped[1], where).toBe(triple[1]);
        const below = pointAt(points, indexOfLabel(points.length, triple[0] ?? ''));
        const top = pointAt(points, indexOfLabel(points.length, triple[1] ?? ''));
        const candidate = pointAt(points, indexOfLabel(points.length, triple[2] ?? ''));
        // "The chain can run straight from below to the candidate without it": the popped point
        // is not strictly left of that edge, which is what lets the edge replace the two.
        expect(cross(below, top, candidate), where).toBeLessThanOrEqual(0);
        const place = placeOf(points, top);
        places.push(place);
        droppedPlaces.push(place);
        // "It is no corner of the hull" — the one thing the turn test does establish.
        expect(place, where).not.toBe('corner');
        if (place === 'edge') {
          // A point on a hull edge is on the boundary, not inside, whatever the sign was.
          expect(message, where).not.toMatch(/inside the hull/);
          if (turn === 0) zeroCrossBoundary++;
          else negativeCrossBoundary++;
        }
      }
      // Every point is pushed once and popped at most once, so the points the tally counts are
      // exactly the ones the pops dropped. It therefore inherits their limit: not corners, and
      // nothing about which side of the ring they came to rest on.
      const tallied = `${JSON.stringify(input)} — ${tally}`;
      expect(counted, tallied).toBe(droppedPlaces.length);
      expect(tally, tallied).not.toMatch(/left inside/);
      expect(tally, tallied).toContain('left out — inside the ring or along one of its edges');
      if (droppedPlaces.includes('edge')) talliesWithBoundary++;
      else if (droppedPlaces.includes('interior')) talliesAllInterior++;
    }
    expect(places).toContain('interior');
    expect(zeroCrossBoundary).toBeGreaterThan(0);
    // The case a fix that branched on the sign of the cross product would still have got wrong.
    expect(negativeCrossBoundary).toBeGreaterThan(0);
    // Both halves of the tally's claim are reached: inputs where every left-out point really is
    // inside, and inputs where some of them sit on an edge, which is what "left inside" missed.
    expect(talliesWithBoundary).toBeGreaterThan(0);
    expect(talliesAllInterior).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// The sweep line
// ---------------------------------------------------------------------------

interface Departure {
  /** The height-ordered sweep line as the step was shown, still holding the leaving segment. */
  status: string[];
  segment: string;
  message: string;
  /** The narration of the step that followed, which is the neighbour test or the next event. */
  next: string;
}

function departures(segments: number): Departure[] {
  const trace = segmentIntersection.run({ segments });
  const out: Departure[] = [];
  trace.events.forEach((event, index) => {
    const message = event.message ?? '';
    const ends = /^x = -?\d+: ([a-z]) ends[.,]/.exec(message);
    if (event.line !== 12 || !ends) return;
    const state = trace.snapshots[index]?.auxiliary['sweep line']?.state;
    out.push({
      status: Array.isArray(state) ? state.map((member) => String(member)) : [],
      segment: ends[1] ?? '',
      message,
      next: trace.events[index + 1]?.message ?? '',
    });
  });
  return out;
}

describe('Sweep line: the pair a departing segment leaves behind', () => {
  it('names the two it sat between only where the height order has two', () => {
    let named = 0;
    let alone = 0;
    for (let segments = 4; segments <= 8; segments++) {
      for (const departure of departures(segments)) {
        const at = departure.status.indexOf(departure.segment);
        const where = `${String(segments)} segments — ${departure.message}`;
        expect(at, `${where} (shown on the sweep line)`).toBeGreaterThanOrEqual(0);
        const below = departure.status[at - 1];
        const above = departure.status[at + 1];
        const printed = /ends, so ([a-z]) and ([a-z]) /.exec(departure.message);
        if (below !== undefined && above !== undefined) {
          named++;
          expect(printed, where).not.toBeNull();
          expect(printed === null ? [] : [printed[1], printed[2]], where).toEqual([below, above]);
          // The pair the sentence prints is the pair the neighbour test is then given.
          expect(departure.next, where).toContain(
            `${below} and ${above} are neighbours on the sweep line once the segment between ` +
              `them has gone`,
          );
        } else {
          alone++;
          expect(printed, where).toBeNull();
          expect(departure.message, where).not.toMatch(/become neighbours/);
          expect(departure.next, where).not.toContain('once the segment between them has gone');
        }
      }
    }
    expect(named).toBeGreaterThan(0);
    expect(alone).toBeGreaterThan(0);
  });
});

describe('Sweep line: the bound the shown structures earn', () => {
  it('declares the cost of the plain arrays its own listing names', () => {
    const listing = segmentIntersection.source.ts;
    const plainArrays =
      listing.includes('const status: Segment[] = [];') &&
      listing.includes('events.shift()') &&
      !/\b(?:Heap|PriorityQueue|EventQueue|Tree)\b/.test(listing);
    const { average, worst } = segmentIntersection.complexity.time;
    if (plainArrays) {
      // Linear search and splice on both arrays: Θ(|status|) for each of the 2n + k events and
      // Θ(n + k) for each queued crossing. Nothing on screen can give a log factor.
      expect([average, worst]).toEqual(['O((n + k)²)', 'O((n + k)²)']);
      expect(worst).not.toMatch(/log/);
    } else {
      // A balanced tree by height and a real event queue make each step O(log n).
      expect([average, worst]).toEqual(['O((n + k) log n)', 'O((n + k) log n)']);
    }
    // And the scan each event pays for is linear in n by measurement, not by formula: most of
    // the segments really are live at once, so |status| is Θ(n) and not Θ(1).
    const widest = (segments: number): number => {
      let longest = 0;
      for (const snapshot of segmentIntersection.run({ segments }).snapshots) {
        const state = snapshot.auxiliary['sweep line']?.state;
        if (Array.isArray(state)) longest = Math.max(longest, state.length);
      }
      return longest;
    };
    for (let segments = 5; segments <= 8; segments++) {
      expect(widest(segments), `${String(segments)} segments`).toBeGreaterThanOrEqual(segments - 2);
    }
  });
});
