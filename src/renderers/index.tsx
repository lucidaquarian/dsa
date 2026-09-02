import type { ReactElement } from 'react';
import type { SnapshotMap, Trace, TraceEvent, TracedKind } from '@/engine/trace';
import { ArrayRenderer } from './ArrayRenderer';
import { GridRenderer } from './GridRenderer';

export type { RendererProps } from './types';

/** Picks the renderer for a trace's structure kind and narrows the snapshot and event types to match. */
export function renderStructure(
  trace: Trace,
  snapshot: SnapshotMap[TracedKind],
  event: TraceEvent<TracedKind> | null,
  width: number,
  height: number,
): ReactElement {
  switch (trace.structure) {
    case 'array':
      return (
        <ArrayRenderer
          snapshot={snapshot as SnapshotMap['array']}
          event={event as TraceEvent<'array'> | null}
          width={width}
          height={height}
        />
      );
    case 'grid':
      return (
        <GridRenderer
          snapshot={snapshot as SnapshotMap['grid']}
          event={event as TraceEvent<'grid'> | null}
          width={width}
          height={height}
        />
      );
  }
}

export { ArrayRenderer, GridRenderer };
