import type { GraphSpec } from './reducers/graph';

/**
 * Text forms of a graph, and the edits the graph editor makes. Every function
 * here is pure: the editor keeps one `GraphSpec` and these turn it into the
 * three representations and back, so editing any of them edits the graph.
 *
 * Text always names nodes by their label; ids stay internal.
 */

export type ParseResult = { spec: GraphSpec } | { error: string };

/** Absent edge in the matrix view. */
export const NO_EDGE = '.';

/** Weights outside this range print in exponent form, which none of the views can read back. */
const MAX_WEIGHT = 1e9;

/** A name has to survive all three formats, which separate on spaces, commas, colons and brackets. */
const BAD_LABEL = /[\s:,()]/;

function checkLabels(labels: string[]): string | null {
  for (const label of labels) {
    if (label === '') return 'A node is missing its name.';
    if (BAD_LABEL.test(label)) {
      return `"${label}" cannot be a name: names have no spaces, colons, commas or brackets.`;
    }
  }
  return null;
}

const MAX_NODES = 26;

const labelOf = (spec: GraphSpec, id: string): string =>
  spec.nodes.find((n) => n.id === id)?.label ?? id;

/** `A`, `B`, … `Z`, then `N26`. */
export function nextLabel(spec: GraphSpec): string {
  const taken = new Set(spec.nodes.map((n) => n.label ?? n.id));
  for (let i = 0; i < MAX_NODES; i++) {
    const label = String.fromCharCode(65 + i);
    if (!taken.has(label)) return label;
  }
  let i = MAX_NODES;
  while (taken.has(`N${i}`)) i++;
  return `N${i}`;
}

/** An id no node currently uses. */
function nextId(spec: GraphSpec): string {
  let i = spec.nodes.length;
  const taken = new Set(spec.nodes.map((n) => n.id));
  while (taken.has(`n${i}`)) i++;
  return `n${i}`;
}

export function emptyGraph(directed = false, weighted = false): GraphSpec {
  return { directed, weighted, nodes: [], edges: [] };
}

/** The edge between two endpoints, in either direction when undirected. */
export function findEdge(
  spec: GraphSpec,
  from: string,
  to: string,
): GraphSpec['edges'][number] | undefined {
  return spec.edges.find(
    (e) => (e.from === from && e.to === to) || (!spec.directed && e.from === to && e.to === from),
  );
}

/** True when the two endpoints already have an edge, in either direction when undirected. */
export function hasEdge(spec: GraphSpec, from: string, to: string): boolean {
  return findEdge(spec, from, to) !== undefined;
}

/**
 * Makes a graph from anywhere else safe to edit: real nodes with usable names, no edge to a
 * node that is not there, no self-loop, and one edge per pair. The views cannot write those,
 * so without this a link could carry a graph the editor cannot draw or read back.
 */
export function sanitise(value: unknown): GraphSpec | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Partial<GraphSpec>;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return null;
  const directed = raw.directed === true;
  const weighted = raw.weighted === true;
  const nodes: GraphSpec['nodes'] = [];
  const ids = new Set<string>();
  for (const node of raw.nodes) {
    if (typeof node !== 'object' || typeof node.id !== 'string' || node.id === '') continue;
    if (ids.has(node.id)) continue;
    const label =
      typeof node.label === 'string' && !BAD_LABEL.test(node.label) ? node.label : undefined;
    const pos =
      node.pos && Number.isFinite(node.pos.x) && Number.isFinite(node.pos.y)
        ? { x: Math.min(1, Math.max(0, node.pos.x)), y: Math.min(1, Math.max(0, node.pos.y)) }
        : undefined;
    ids.add(node.id);
    nodes.push({
      id: node.id,
      label: label ?? nextLabel({ directed, weighted, nodes, edges: [] }),
      pos,
    });
  }
  let spec: GraphSpec = { directed, weighted, nodes, edges: [] };
  for (const edge of raw.edges) {
    if (typeof edge !== 'object' || typeof edge.from !== 'string' || typeof edge.to !== 'string') {
      continue;
    }
    if (!ids.has(edge.from) || !ids.has(edge.to)) continue;
    const weight =
      typeof edge.weight === 'number' &&
      Number.isFinite(edge.weight) &&
      Math.abs(edge.weight) <= MAX_WEIGHT
        ? edge.weight
        : 1;
    spec = addEdge(spec, edge.from, edge.to, weight);
  }
  return spec;
}

export function addNode(spec: GraphSpec, pos?: { x: number; y: number }): GraphSpec {
  const node = { id: nextId(spec), label: nextLabel(spec), pos };
  return { ...spec, nodes: [...spec.nodes, node] };
}

export function removeNode(spec: GraphSpec, id: string): GraphSpec {
  return {
    ...spec,
    nodes: spec.nodes.filter((n) => n.id !== id),
    edges: spec.edges.filter((e) => e.from !== id && e.to !== id),
  };
}

export function moveNode(spec: GraphSpec, id: string, pos: { x: number; y: number }): GraphSpec {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    ...spec,
    nodes: spec.nodes.map((n) =>
      n.id === id ? { ...n, pos: { x: clamp(pos.x), y: clamp(pos.y) } } : n,
    ),
  };
}

/** Adds an edge unless it is a self-loop or a duplicate. */
export function addEdge(spec: GraphSpec, from: string, to: string, weight = 1): GraphSpec {
  if (from === to || hasEdge(spec, from, to)) return spec;
  const edge = spec.weighted ? { from, to, weight } : { from, to };
  return { ...spec, edges: [...spec.edges, edge] };
}

export function removeEdge(spec: GraphSpec, index: number): GraphSpec {
  return { ...spec, edges: spec.edges.filter((_, i) => i !== index) };
}

export function setWeight(spec: GraphSpec, index: number, weight: number): GraphSpec {
  return {
    ...spec,
    edges: spec.edges.map((e, i) => (i === index ? { ...e, weight } : e)),
  };
}

/** Switching to undirected merges antiparallel pairs, which would otherwise draw on top of each other. */
export function setDirected(spec: GraphSpec, directed: boolean): GraphSpec {
  if (directed === spec.directed) return spec;
  if (directed) return { ...spec, directed };
  const kept: GraphSpec['edges'] = [];
  const seen = new Set<string>();
  for (const edge of spec.edges) {
    const key = [edge.from, edge.to].sort().join('-');
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(edge);
  }
  return { ...spec, directed, edges: kept };
}

/** Turning weights on gives every edge a weight; turning them off drops them. */
export function setWeighted(spec: GraphSpec, weighted: boolean): GraphSpec {
  if (weighted === spec.weighted) return spec;
  return {
    ...spec,
    weighted,
    edges: spec.edges.map((e) =>
      weighted ? { from: e.from, to: e.to, weight: e.weight ?? 1 } : { from: e.from, to: e.to },
    ),
  };
}

/** `A: B(4), C` — one line per node, in node order. */
export function toAdjacencyList(spec: GraphSpec): string {
  return spec.nodes
    .map((node) => {
      const out = spec.edges
        .filter((e) => e.from === node.id || (!spec.directed && e.to === node.id))
        .map((e) => {
          const other = e.from === node.id ? e.to : e.from;
          const label = labelOf(spec, other);
          return spec.weighted ? `${label}(${e.weight ?? 1})` : label;
        });
      return `${node.label ?? node.id}:${out.length > 0 ? ` ${out.join(', ')}` : ''}`;
    })
    .join('\n');
}

/** `A B 4` — one line per edge, plus a bare label for a node with no edges. */
export function toEdgeList(spec: GraphSpec): string {
  const connected = new Set(spec.edges.flatMap((e) => [e.from, e.to]));
  const lines = spec.edges.map((e) => {
    const pair = `${labelOf(spec, e.from)} ${labelOf(spec, e.to)}`;
    return spec.weighted ? `${pair} ${e.weight ?? 1}` : pair;
  });
  const loners = spec.nodes.filter((n) => !connected.has(n.id)).map((n) => n.label ?? n.id);
  return [...lines, ...loners].join('\n');
}

/** A header row of labels, then one row per node with weights, or `.` for no edge. */
export function toMatrix(spec: GraphSpec): string {
  const labels = spec.nodes.map((n) => n.label ?? n.id);
  const cell = (from: string, to: string): string => {
    const edge = spec.edges.find(
      (e) => (e.from === from && e.to === to) || (!spec.directed && e.from === to && e.to === from),
    );
    if (!edge) return NO_EDGE;
    return spec.weighted ? String(edge.weight ?? 1) : '1';
  };
  const rows = spec.nodes.map((node) => [
    node.label ?? node.id,
    ...spec.nodes.map((other) => cell(node.id, other.id)),
  ]);
  const width = Math.max(1, ...labels.map((l) => l.length), ...rows.flat().map((c) => c.length));
  const pad = (text: string) => text.padStart(width);
  return [
    [pad(''), ...labels.map(pad)].join(' '),
    ...rows.map((row) => row.map(pad).join(' ')),
  ].join('\n');
}

const lines = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

function specFromLabels(
  labels: string[],
  directed: boolean,
  weighted: boolean,
): { spec: GraphSpec; ids: Map<string, string> } | { error: string } {
  const bad = checkLabels(labels);
  if (bad !== null) return { error: bad };
  const ids = new Map<string, string>();
  labels.forEach((label, i) => ids.set(label, `n${i}`));
  if (ids.size !== labels.length) return { error: 'Every node needs a different name.' };
  return {
    spec: {
      directed,
      weighted,
      nodes: labels.map((label, i) => ({ id: `n${i}`, label })),
      edges: [],
    },
    ids,
  };
}

/**
 * Keeps the previous node order for names that survive an edit, appending new ones.
 * Only the edge list needs this: it has no node order of its own, so without it a round
 * trip through the edge list would shuffle the rows of the matrix. The list and the matrix
 * spell the order out, and an edit that reorders them means it.
 */
export function keepOrder(next: GraphSpec, previous: GraphSpec): GraphSpec {
  const order = previous.nodes.map((n) => n.label ?? n.id);
  const rank = (label: string) => {
    const i = order.indexOf(label);
    return i === -1 ? order.length + next.nodes.findIndex((n) => (n.label ?? n.id) === label) : i;
  };
  return {
    ...next,
    nodes: [...next.nodes].sort((a, b) => rank(a.label ?? a.id) - rank(b.label ?? b.id)),
  };
}

/** Keeps the positions of nodes that survive a text edit, matched by label. */
export function keepPositions(next: GraphSpec, previous: GraphSpec): GraphSpec {
  const byLabel = new Map(previous.nodes.map((n) => [n.label ?? n.id, n.pos]));
  return {
    ...next,
    nodes: next.nodes.map((n) => {
      const pos = byLabel.get(n.label ?? n.id);
      return pos ? { ...n, pos } : n;
    }),
  };
}

/** Plain decimals only, in every view: those are what the views write back. */
const WEIGHT = /^-?\d+(?:\.\d+)?$/;

function parseWeight(raw: string): number | null {
  if (!WEIGHT.test(raw.trim())) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > MAX_WEIGHT) return null;
  return n;
}

/** The same pair given two different weights is a mistake worth naming, not one to drop. */
function weightClash(
  spec: GraphSpec,
  from: string,
  to: string,
  weight: number,
  names: (id: string) => string,
): string | null {
  const existing = spec.weighted ? findEdge(spec, from, to) : undefined;
  if (!existing || (existing.weight ?? 1) === weight) return null;
  return `${names(from)} and ${names(to)} are given two weights, ${existing.weight ?? 1} and ${weight}.`;
}

/** `A: B(4), C` per line. The names on the left define the nodes, in order. */
export function parseAdjacencyList(
  text: string,
  directed: boolean,
  weighted: boolean,
): ParseResult {
  const rows = lines(text);
  const labels: string[] = [];
  const parsed: { from: string; entries: string[] }[] = [];
  for (const row of rows) {
    const colon = row.indexOf(':');
    if (colon === -1) return { error: `Line "${row}" needs a colon after the node name.` };
    const from = row.slice(0, colon).trim();
    if (from === '') return { error: 'A line is missing its node name.' };
    labels.push(from);
    const rest = row.slice(colon + 1).trim();
    parsed.push({ from, entries: rest === '' ? [] : rest.split(',').map((e) => e.trim()) });
  }
  const base = specFromLabels(labels, directed, weighted);
  if ('error' in base) return base;
  let spec = base.spec;
  for (const { from, entries } of parsed) {
    for (const entry of entries) {
      const match = /^([^()]+?)(?:\(([^()]*)\))?$/.exec(entry);
      if (!match?.[1]) return { error: `Cannot read "${entry}".` };
      const to = match[1].trim();
      const toId = base.ids.get(to);
      if (toId === undefined) return { error: `"${to}" has no line of its own.` };
      const fromId = base.ids.get(from) ?? '';
      if (fromId === toId) return { error: `"${from}" cannot link to itself.` };
      const weight = match[2] === undefined ? 1 : parseWeight(match[2]);
      if (weight === null) return { error: `Cannot read "${entry}".` };
      const clash = weightClash(spec, fromId, toId, weight, (id) => labelOf(spec, id));
      if (clash !== null) return { error: clash };
      spec = addEdge(spec, fromId, toId, weight);
    }
  }
  return { spec };
}

/** `A B 4` per line, or a bare name for a node with no edges. */
export function parseEdgeList(text: string, directed: boolean, weighted: boolean): ParseResult {
  const rows = lines(text).map((row) => row.split(/[\s,]+/).filter(Boolean));
  const labels: string[] = [];
  for (const row of rows) {
    for (const part of row.slice(0, 2)) if (!labels.includes(part)) labels.push(part);
  }
  const base = specFromLabels(labels, directed, weighted);
  if ('error' in base) return base;
  let spec = base.spec;
  for (const row of rows) {
    if (row.length === 1) continue;
    if (row.length > 3) return { error: `Line "${row.join(' ')}" has too many parts.` };
    const [from, to, rawWeight] = row;
    if (from === undefined || to === undefined) continue;
    if (from === to) return { error: `"${from}" cannot link to itself.` };
    const weight = rawWeight === undefined ? 1 : parseWeight(rawWeight);
    if (weight === null) return { error: `"${rawWeight ?? ''}" is not a number.` };
    const fromId = base.ids.get(from) ?? '';
    const toId = base.ids.get(to) ?? '';
    const clash = weightClash(spec, fromId, toId, weight, (id) => labelOf(spec, id));
    if (clash !== null) return { error: clash };
    spec = addEdge(spec, fromId, toId, weight);
  }
  return { spec };
}

/** A header row of names, then one row per node: a weight, or `.` for no edge. */
export function parseMatrix(text: string, directed: boolean, weighted: boolean): ParseResult {
  const rows = lines(text).map((row) => row.split(/\s+/).filter(Boolean));
  const header = rows[0];
  if (!header) {
    // An empty table is an empty graph, which is what `toMatrix` writes for one.
    return text.trim() === ''
      ? { spec: emptyGraph(directed, weighted) }
      : { error: 'The first line lists the node names.' };
  }
  const labels = header;
  const base = specFromLabels(labels, directed, weighted);
  if ('error' in base) return base;
  const body = rows.slice(1);
  if (body.length !== labels.length) {
    return { error: `Expected ${labels.length} rows after the header, found ${body.length}.` };
  }
  let spec = base.spec;
  for (const [r, row] of body.entries()) {
    const name = row[0];
    if (name !== labels[r])
      return { error: `Row ${r + 1} should start with "${labels[r] ?? ''}".` };
    const cells = row.slice(1);
    if (cells.length !== labels.length) {
      return { error: `Row "${name}" needs ${labels.length} values, found ${cells.length}.` };
    }
    for (const [c, cell] of cells.entries()) {
      // Without weights a 0 is the usual way to write "no edge"; with them it is a real weight.
      if (cell === NO_EDGE || (!weighted && cell === '0')) continue;
      if (r === c) return { error: `"${name}" cannot link to itself.` };
      const weight = parseWeight(cell);
      if (weight === null) return { error: `"${cell}" is not a number or "${NO_EDGE}".` };
      const from = base.ids.get(labels[r] ?? '') ?? '';
      const to = base.ids.get(labels[c] ?? '') ?? '';
      const clash = weightClash(spec, from, to, weight, (id) => labelOf(spec, id));
      if (clash !== null) return { error: clash };
      spec = addEdge(spec, from, to, weight);
    }
  }
  return { spec };
}

export type View = 'list' | 'matrix' | 'edges';

export const VIEW_LABELS: Readonly<Record<View, string>> = {
  list: 'Adjacency list',
  matrix: 'Matrix',
  edges: 'Edge list',
};

export function toText(view: View, spec: GraphSpec): string {
  if (view === 'list') return toAdjacencyList(spec);
  if (view === 'matrix') return toMatrix(spec);
  return toEdgeList(spec);
}

export function parseText(
  view: View,
  text: string,
  directed: boolean,
  weighted: boolean,
): ParseResult {
  if (view === 'list') return parseAdjacencyList(text, directed, weighted);
  if (view === 'matrix') return parseMatrix(text, directed, weighted);
  return parseEdgeList(text, directed, weighted);
}
