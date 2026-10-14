import type { GraphField, InputSchema } from '@/engine/registry';
import type { GraphSpec } from '@/engine/reducers/graph';
import { generateGraph, PRESETS, type GraphKind, type GraphOptions } from './generate';

export interface GraphInput {
  graph: GraphSpec;
  graphKind?: string;
  graphSize?: number;
}

export interface GraphInputOptions {
  kinds: GraphKind[];
  presets?: string[];
  size?: { min: number; max: number; default: number };
  directed?: boolean;
  weighted?: boolean;
  weightRange?: [number, number];
  /** False on a page that cannot take a pair joined both ways; see `GraphField`. */
  antiparallel?: boolean;
}

export function graphSchema(o: GraphInputOptions): InputSchema {
  const field: GraphField = {
    kind: 'graph',
    key: 'graph',
    label: 'Graph',
    kinds: o.kinds,
    presets: o.presets,
    size: o.size ?? { min: 3, max: 12, default: 7 },
    directed: o.directed,
    weighted: o.weighted,
    weightRange: o.weightRange,
    antiparallel: o.antiparallel,
  };
  return { fields: [field] };
}

/**
 * A preset, oriented the way the page that offers it reads graphs.
 *
 * Presets are stored one way and offered on pages that need them another: `classic-7` is stored
 * undirected, and floyd-warshall, graph-transpose and transitive-closure all read it as directed
 * (each one's `run` sets `directed: true` on the spec before using it). Both doors into a page —
 * the generator and the Edit panel's dropdown — have to apply the page's own orientation, or the
 * page's schema refuses the graph its own dropdown just set.
 */
export function presetFor(name: string, o: { directed?: boolean }): GraphSpec | undefined {
  const preset = PRESETS[name];
  if (preset === undefined || o.directed === undefined || o.directed === preset.directed) {
    return preset;
  }
  return { ...preset, directed: o.directed };
}

/** Seeded input: alternates over the offered kinds so random play shows each generator. */
export function generateGraphInput(
  seed: number,
  o: GraphInputOptions,
  extra: GraphOptions = {},
): GraphInput {
  const size = o.size ?? { min: 3, max: 12, default: 7 };
  const kinds = [...o.kinds, ...(o.presets ?? []).map((p) => `preset:${p}`)];
  const kind = kinds[seed % kinds.length] ?? o.kinds[0] ?? 'connected';
  const graph = kind.startsWith('preset:')
    ? (presetFor(kind.slice(7), o) ?? generateGraph('connected', seed, size.default))
    : generateGraph(kind as GraphKind, seed, size.default, {
        directed: o.directed,
        weighted: o.weighted,
        weightRange: o.weightRange,
        ...extra,
      });
  return { graph, graphKind: kind, graphSize: size.default };
}

/** Last node id in the spec, used as the default target. */
export function targetNode(spec: GraphSpec): string | null {
  return spec.nodes[spec.nodes.length - 1]?.id ?? null;
}

/** First node id in the spec, used as the default start. */
export function startNode(spec: GraphSpec): string | null {
  return spec.nodes[0]?.id ?? null;
}
