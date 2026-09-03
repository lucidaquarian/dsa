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
  };
  return { fields: [field] };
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
    ? (PRESETS[kind.slice(7)] ?? generateGraph('connected', seed, size.default))
    : generateGraph(kind as GraphKind, seed, size.default, {
        directed: o.directed,
        weighted: o.weighted,
        ...extra,
      });
  return { graph, graphKind: kind, graphSize: size.default };
}

/** First node id in the spec, used as the default start. */
export function startNode(spec: GraphSpec): string | null {
  return spec.nodes[0]?.id ?? null;
}
