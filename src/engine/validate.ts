import type { GraphField, InputSchema, IntArrayField } from './registry';

/**
 * Whether an input is one the algorithm's own schema says is legal.
 *
 * The Edit panel has always checked what it types: size, range, distinctness, order. A link has
 * never been checked at all — `decodeShare` accepts any JSON object and the store handed it
 * straight to `run()`. `MAX_INPUT_CHARS` looks like a limit and is not: it caps the *encoding*,
 * so a link could carry 1,550 values to a page whose schema says sixty.
 *
 * That was not a slow page, it was a dead tab. Bubble sort at n=200 emits 49,555 events and a
 * 253 MB trace, because every event carries a whole snapshot: the events grow with the square of
 * the input and the memory with its cube. At n=400 the run did not finish inside four minutes.
 *
 * So the schema became the one place that says what an input may be, and both doors read it.
 */

const MAX_STRING = 4096;

/**
 * Ceiling for an array under a key no field declares. Generous on purpose: it is a stop on the
 * runaway case, not a second opinion about a page whose own schema already had its say.
 */
const MAX_UNDECLARED_ARRAY = 256;

/**
 * Every constraint an `intArray` field declares, checked in one place. The Edit panel parses the
 * text and then calls this; the store calls it on the way in from a link. Two doors, one checker,
 * so the two cannot drift — which is what the panel validating and the URL not was.
 */
export function checkIntArray(field: IntArrayField, value: unknown): string | null {
  if (!Array.isArray(value)) return `${field.label} must be a list of whole numbers.`;
  const { min, max } = field.size;
  if (value.length < min || value.length > max) {
    return `Enter between ${String(min)} and ${String(max)} values.`;
  }
  const [lo, hi] = field.range;
  for (const v of value) {
    if (typeof v !== 'number' || !Number.isInteger(v)) {
      return `"${String(v)}" is not an integer.`;
    }
    if (v < lo || v > hi) {
      return `${String(v)} is outside the allowed range ${String(lo)} to ${String(hi)}.`;
    }
  }
  const numbers = value as number[];
  if (field.distinct === true && new Set(numbers).size !== numbers.length) {
    return 'Values must be distinct.';
  }
  if (field.sorted === true && numbers.some((v, i) => i > 0 && v < (numbers[i - 1] ?? v))) {
    return 'Values must be in ascending order.';
  }
  return null;
}

/**
 * Every constraint a `graph` field declares, checked in one place.
 *
 * The size check was here first, because size is what makes a trace enormous. Shape turned out to
 * matter as much: three pages compute a silently wrong answer when handed a graph their own field
 * says they never take. `bellman-ford`, `spfa` and `johnson` declare `directed: true` and relax
 * each edge one way, which is correct for a directed graph; handed an undirected one they report
 * the directed distances with no sign that anything is wrong. Measured against a reference
 * Dijkstra on one such graph, they answered 8, 10 and 13 where the truth was 1, 3 and 6.
 *
 * An unweighted graph on a weighted page is a different matter and is allowed: the reducer and the
 * tracer both default a missing weight to 1, so such a graph animates correctly as hop counts, and
 * `dag-shortest-path` ships exactly that as one of its own presets. What is refused here is what
 * produces a wrong answer, not what merely differs from the field's default.
 *
 * The editor and the generator already refuse a self-loop and a repeated pair, so `neighbours()`
 * and `edgeBetween()` are written for a simple graph throughout the catalogue. This is the third
 * door, and it has to refuse what the other two do.
 */
export function checkGraph(field: GraphField, value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return `${field.label} is not a graph.`;
  const nodes: unknown = Reflect.get(value, 'nodes');
  const edges: unknown = Reflect.get(value, 'edges');
  if (Array.isArray(nodes) && nodes.length > field.size.max) {
    return `${field.label} takes at most ${String(field.size.max)} nodes.`;
  }
  // And from below, which nothing checked. The Edit panel's size control cannot go under the
  // declared minimum, so the only way in is a hand-written link — which is exactly what this
  // function is here to measure. Nine pages crashed on a graph with no nodes or one node: four
  // flow pages asked the tracer for the label of `ids[0] ?? ''`, `topological-sort-kahn` armed a
  // step its empty loop never emitted, `dinic` sent Infinity from a source that was also the
  // sink and never finished, and `spfa` called a graph with no arcs a negative cycle. A page
  // that says it takes three nodes should not be handed none.
  if (Array.isArray(nodes) && nodes.length < field.size.min) {
    return `${field.label} needs at least ${String(field.size.min)} ${
      field.size.min === 1 ? 'node' : 'nodes'
    }.`;
  }
  const directed: unknown = Reflect.get(value, 'directed');
  if (
    field.directed !== undefined &&
    typeof directed === 'boolean' &&
    directed !== field.directed
  ) {
    return field.directed
      ? `${field.label} must be directed on this page.`
      : `${field.label} must be undirected on this page.`;
  }
  if (!Array.isArray(edges)) return null;
  const ids = new Set<string>(
    Array.isArray(nodes)
      ? nodes
          .map((n) =>
            typeof n === 'object' && n !== null ? String(Reflect.get(n, 'id') ?? '') : '',
          )
          .filter((id) => id !== '')
      : [],
  );
  const seen = new Set<string>();
  for (const edge of edges) {
    if (typeof edge !== 'object' || edge === null) return `${field.label} has a malformed edge.`;
    const from = String(Reflect.get(edge, 'from') ?? '');
    const to = String(Reflect.get(edge, 'to') ?? '');
    if (ids.size > 0 && (!ids.has(from) || !ids.has(to))) {
      return `${field.label} has an edge between nodes it does not contain.`;
    }
    // A simple graph, the way both the editor and the generator build one: a loop would count
    // once in `neighbours()` where the convention says twice, and a repeated pair would make
    // `edgeBetween()` answer with whichever copy came first.
    if (from === to) return `${field.label} cannot link a node to itself.`;
    const key = directed === true ? `${from}>${to}` : [from, to].sort().join('~');
    if (seen.has(key)) return `${field.label} has the same pair of nodes joined twice.`;
    seen.add(key);
    const weight: unknown = Reflect.get(edge, 'weight');
    const range = field.weightRange;
    if (range && typeof weight === 'number' && (weight < range[0] || weight > range[1])) {
      return `${field.label} has a weight outside ${String(range[0])} to ${String(range[1])}.`;
    }
  }
  return null;
}

/**
 * The first way `input` breaks the schema, or null if it keeps to it.
 *
 * Deliberately forgiving about shape and strict about size. A field the input does not mention is
 * not an error — several algorithms carry optional fields, and a link written against an older
 * version of a page should still open — but a field it *does* mention has to be within what the
 * page says it accepts. Unknown keys are left alone for the same reason.
 */
export function validateInput(schema: InputSchema, input: unknown): string | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return 'That input is not a set of fields.';
  }
  const record = input as Record<string, unknown>;
  for (const field of schema.fields) {
    const value = record[field.key];
    if (value === undefined) continue;
    switch (field.kind) {
      case 'intArray': {
        const error = checkIntArray(field, value);
        if (error !== null) return error;
        break;
      }
      case 'int': {
        if (typeof value !== 'number' || !Number.isInteger(value)) {
          return `${field.label} must be a whole number.`;
        }
        if (value < field.range[0] || value > field.range[1]) {
          return `${field.label} must be between ${String(field.range[0])} and ${String(field.range[1])}.`;
        }
        break;
      }
      case 'string': {
        if (typeof value !== 'string') return `${field.label} must be text.`;
        if (value.length > field.maxLength) {
          return `${field.label} is longer than the ${String(field.maxLength)} characters allowed.`;
        }
        break;
      }
      case 'select': {
        if (typeof value !== 'string' || !field.options.includes(value)) {
          return `${field.label} must be one of: ${field.options.join(', ')}.`;
        }
        break;
      }
      case 'graph': {
        const wrong = checkGraph(field, value);
        if (wrong !== null) return wrong;
        break;
      }
    }
  }
  // Leaving an unnamed key alone is right for shape and wrong for size: an enormous array under
  // a key this schema happens not to declare would sail past everything above. `list-merge-two`
  // found that — its fields are `left` and `right`, so a payload keyed `values` was simply not
  // looked at. Nothing the catalogue reads is longer than the largest size any field declares.
  const declared = schema.fields.map((f) =>
    f.kind === 'intArray' || f.kind === 'graph' ? f.size.max : 0,
  );
  const longest = Math.max(MAX_UNDECLARED_ARRAY, ...declared);
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === 'string' && value.length > MAX_STRING) {
      return `${key} is far longer than any page accepts.`;
    }
    if (Array.isArray(value) && value.length > longest) {
      return `${key} holds ${String(value.length)} entries, more than this page can draw.`;
    }
  }
  return null;
}
