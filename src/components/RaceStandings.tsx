import { motion } from 'motion/react';
import { Link } from 'react-router';
import { ordinal, seconds, type LaneState } from '@/engine/race';

/**
 * Who is winning, while it is still being won.
 *
 * The race page had a results card, and it sat below thirteen lane cards and appeared only once
 * the last lane was home — so during the race, which is the only time the question is live, the
 * standings were a matter of reading a percentage off each of thirteen headers and sorting them
 * yourself. The page's own sentence promises that "the order they finish in shows how much work
 * each algorithm does"; this is where that order is legible.
 */

/** Fraction of its trace a lane has played. A lane with no events has nothing left to do. */
function fraction(lane: LaneState): number {
  return lane.total === 0 ? 1 : lane.cursor / lane.total;
}

/**
 * The running order: lanes that are home in the order they got there, then the rest by how far
 * they have to go. `sort` is stable, so lanes level with each other keep the order they race in
 * rather than swapping places on every frame.
 */
export function standingsOrder(lanes: readonly LaneState[]): LaneState[] {
  return [...lanes].sort((a, b) => {
    if (a.place !== null && b.place !== null) return a.place - b.place;
    if (a.place !== null) return -1;
    if (b.place !== null) return 1;
    return fraction(b) - fraction(a);
  });
}

export function RaceStandings({
  lanes,
  laneQuery,
}: {
  lanes: readonly LaneState[];
  laneQuery: string;
}) {
  const order = standingsOrder(lanes);
  const home = order.filter((l) => l.place !== null).length;
  if (order.length === 0) return null;
  return (
    <section className="panel px-4 py-3" aria-label="Standings" data-testid="race-standings">
      <div className="flex items-baseline justify-between gap-3">
        <span className="panel-title">Standings</span>
        <span className="text-ink-muted text-[11px] tabular-nums" data-testid="standings-count">
          {home === order.length ? 'all home' : `${String(home)} of ${String(order.length)} home`}
        </span>
      </div>
      <ol className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {order.map((lane, i) => {
          const done = lane.place !== null;
          const won = lane.place === 1;
          return (
            // `layout` is what makes it read as a race: a lane that passes another slides past it
            // rather than teleporting, so the movement itself is the thing you notice.
            <motion.li
              key={lane.id}
              layout
              className="flex items-center gap-2 text-[13px]"
              data-testid="standing"
              data-place={lane.place ?? undefined}
            >
              <span
                className={
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] tabular-nums ' +
                  (won ? 'bg-accent font-semibold text-white' : 'text-ink-muted')
                }
              >
                {i + 1}
              </span>
              <Link
                to={{ pathname: `/sorting/${lane.id}`, search: laneQuery }}
                className="tap truncate underline-offset-2 hover:underline"
              >
                {lane.name}
              </Link>
              <span
                className="ml-auto h-1 w-16 shrink-0 overflow-hidden rounded-full"
                style={{ background: 'var(--color-border-strong)' }}
                aria-hidden="true"
              >
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${String(fraction(lane) * 100)}%`,
                    background: done ? 'var(--color-state-sorted)' : 'var(--color-accent)',
                  }}
                />
              </span>
              <span className="text-ink-muted w-12 shrink-0 text-right font-mono text-[11px] tabular-nums">
                {done ? seconds(lane.finishTime) : `${String(Math.floor(fraction(lane) * 100))}%`}
              </span>
              <span className="sr-only">
                {done ? `finished ${ordinal(lane.place ?? 0)}` : 'still running'}
              </span>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}
