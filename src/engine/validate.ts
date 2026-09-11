import type { InputSchema, IntArrayField } from './registry';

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
        // A graph travels as a spec object rather than as a field value; its own reducer rejects
        // a malformed one. What matters here is the size, which is what makes a trace enormous.
        if (typeof value !== 'object' || value === null) return `${field.label} is not a graph.`;
        const nodes: unknown = Reflect.get(value, 'nodes');
        if (Array.isArray(nodes) && nodes.length > field.size.max) {
          return `${field.label} takes at most ${String(field.size.max)} nodes.`;
        }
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
