import { createGridSnapshot } from '@/engine/reducers/grid';
import { createTreeSnapshot } from '@/engine/reducers/tree';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { indexLabels } from './input';

export const CALLS = 'calls';
export const TABLE = 'table';

/** A call tree on the left and a one-row table on the right, shared by the recursive Fibonacci demos. */
export function fibTracer(n: number, rowLabel: string): CompositeTracer {
  return CompositeTracer.of(
    [
      { name: CALLS, kind: 'tree', title: 'Call tree', state: createTreeSnapshot() },
      {
        name: TABLE,
        kind: 'grid',
        title: rowLabel,
        state: createGridSnapshot(1, n + 1, {
          rowLabels: [rowLabel],
          colLabels: indexLabels(n + 1),
        }),
      },
    ],
    { weights: [3, 2], direction: 'row' },
  );
}

export const tree = (event: EventMap['tree']): PanelEvent => ({ name: CALLS, kind: 'tree', event });
export const grid = (event: EventMap['grid']): PanelEvent => ({ name: TABLE, kind: 'grid', event });
