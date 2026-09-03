import type { ReactElement } from 'react';
import type { SnapshotMap, Trace, TraceEvent, TracedKind } from '@/engine/trace';
import { ArrayRenderer } from './ArrayRenderer';
import { GridRenderer } from './GridRenderer';
import { LinkedRenderer } from './LinkedRenderer';
import { TreeRenderer } from './TreeRenderer';
import { CompositeRenderer } from './CompositeRenderer';
import { GraphRenderer } from './GraphRenderer';
import { HashTableRenderer } from './HashTableRenderer';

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
    case 'linked':
      return (
        <LinkedRenderer
          snapshot={snapshot as SnapshotMap['linked']}
          event={event as TraceEvent<'linked'> | null}
          width={width}
          height={height}
        />
      );
    case 'tree':
      return (
        <TreeRenderer
          snapshot={snapshot as SnapshotMap['tree']}
          event={event as TraceEvent<'tree'> | null}
          width={width}
          height={height}
        />
      );
    case 'composite':
      return (
        <CompositeRenderer
          snapshot={snapshot as SnapshotMap['composite']}
          event={event as TraceEvent<'composite'> | null}
          width={width}
          height={height}
        />
      );
    case 'graph':
      return (
        <GraphRenderer
          snapshot={snapshot as SnapshotMap['graph']}
          event={event as TraceEvent<'graph'> | null}
          width={width}
          height={height}
        />
      );
    case 'hash':
      return (
        <HashTableRenderer
          snapshot={snapshot as SnapshotMap['hash']}
          event={event as TraceEvent<'hash'> | null}
          width={width}
          height={height}
        />
      );
  }
}

export {
  ArrayRenderer,
  CompositeRenderer,
  GraphRenderer,
  GridRenderer,
  HashTableRenderer,
  LinkedRenderer,
  TreeRenderer,
};
