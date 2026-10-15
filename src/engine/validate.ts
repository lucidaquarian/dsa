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
/**
 * A whole number inside [min, max], for a field an incoming input may simply not carry.
 *
 * `validateInput` deliberately accepts an input that omits a field, so a link written against an
 * older version of a page still opens — which leaves every `run` to make something of
 * `undefined`. The usual `Math.max(min, Math.min(max, Math.round(value)))` makes nothing of it:
 * every comparison with NaN is false, so NaN passes through both bounds. Two pages then looped
 * on it for ever — `gcd-euclid`'s `while (b !== 0)`, since NaN !== 0, pushing a row per turn
 * until the heap went, and `miller-rabin`, where `Math.max(3, NaN) | 1` is 1 because the bitwise
 * OR coerces NaN to 0 and undoes the clamp, after which `splitOdd(0)` halves zero for ever.
 * Neither throws, and a `try`/`catch` cannot catch a loop that never ends: the only symptom is a
 * tab that never answers.
 */
export function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const rounded = typeof value === 'number' ? Math.round(value) : Number.NaN;
  if (!Number.isFinite(rounded)) return fallback;
  return Math.max(min, Math.min(max, rounded));
}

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
  // A pair joined both ways, on a page that cannot price one. See `antiparallel` on GraphField:
  // the shared residual network has one number per ordered pair, so an undo and a real arc in
  // the same direction are indistinguishable, and only the cost page needs them apart.
  if (field.antiparallel === false && directed === true) {
    for (const key of seen) {
      const [from = '', to = ''] = key.split('>');
      if (seen.has(`${to}>${from}`)) {
        return (
          `${field.label} joins two nodes in both directions, which this page cannot price: ` +
          `an arc back along a pair is already how it undoes flow.`
        );
      }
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
  // Last, so a field's own message wins over a rule about the whole input: a window whose end is
  // outside the field's range should say so rather than complain about its width.
  return schema.check?.(record) ?? null;
}

/** A plain object, which is the only shape an input can be merged into. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A shared input, completed from the input its own seed produces.
 *
 * A link carries a seed and, when the reader has edited something, a whole input beside it. Both
 * doors run that input through `validateInput`, and a field the input simply omits passes: there
 * is nothing to measure. What happens next was down to the page. Measured across the catalogue,
 * 498 of the (page, declared field) pairs can have a field dropped and 0 are refused — 176 cope,
 * because the page falls back to a default of its own, and **322 throw**, on 253 of the 299
 * pages, which reaches the reader as `Cannot read properties of undefined (reading 'map')` where
 * a sentence should be.
 *
 * Refusing the omission would have been the smaller change and the wrong one: it would turn
 * those 176 working links into errors. So the door completes the input instead — the keys the
 * link gives win, and the rest come from the seed that is in the link beside them, which is both
 * legal by construction and reproducible by anyone holding the URL. Links this app writes are
 * whole inputs, so this only ever fires for one that was hand-edited or left over from an older
 * shape of the page.
 *
 * Anything that is not a plain object is passed through untouched for `validateInput` to refuse,
 * because merging into it would invent a shape its page never declared.
 */
export function completeInput(seeded: unknown, given: unknown): unknown {
  if (!isRecord(given) || !isRecord(seeded)) return given;
  return { ...seeded, ...given };
}
