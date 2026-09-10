/**
 * Which topics the catalogue leads with.
 *
 * Seventeen equal cards give the eye nowhere to start, so the grid leads with three. Picking
 * them by progress rather than by registration order means the front of the page answers the
 * question someone coming back actually has — where was I — and, on a first visit, still opens
 * on the topics the curriculum opens on.
 */
import { countWatched, isStarted, type Progress } from './progress';

export type TopicState = 'continue' | 'complete' | 'start';

export interface Topic<C extends string = string> {
  category: C;
  ids: string[];
}

export interface RankedTopic<C extends string = string> extends Topic<C> {
  state: TopicState;
  done: number;
  started: number;
}

/** How many cards the featured row holds. */
export const FEATURED = 3;

function describe<C extends string>(topic: Topic<C>, progress: Progress): RankedTopic<C> {
  const done = countWatched(progress, topic.ids);
  const started = topic.ids.reduce((n, id) => (isStarted(progress, id) ? n + 1 : n), 0);
  const state: TopicState =
    done === topic.ids.length && done > 0
      ? 'complete'
      : started > 0 || done > 0
        ? 'continue'
        : 'start';
  return { ...topic, state, done, started };
}

/**
 * The topics in the order the grid should show them: anything under way first, then anything
 * untouched, then anything finished, with the catalogue's own order breaking every tie.
 *
 * Finished topics go last rather than first on purpose. A completed topic is the one card on the
 * page with nothing left to do on it, so leading with it would spend the most prominent slot on
 * the least useful destination.
 */
export function rankTopics<C extends string>(
  topics: readonly Topic<C>[],
  progress: Progress,
): RankedTopic<C>[] {
  const RANK: Readonly<Record<TopicState, number>> = { continue: 0, start: 1, complete: 2 };
  return topics
    .map((t) => describe(t, progress))
    .map((t, index) => ({ t, index }))
    .sort((a, b) => RANK[a.t.state] - RANK[b.t.state] || a.index - b.index)
    .map(({ t }) => t);
}
