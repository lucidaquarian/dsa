import type { SnapshotMap, TraceEvent, TracedKind } from '@/engine/trace';

export interface RendererProps<K extends TracedKind> {
  snapshot: SnapshotMap[K];
  /** Event that produced `snapshot`; null at the initial state. */
  event: TraceEvent<K> | null;
  width: number;
  height: number;
}
