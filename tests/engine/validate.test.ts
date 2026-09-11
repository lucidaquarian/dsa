import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { encodeInput, MAX_INPUT_CHARS } from '@/engine/share';
import { MAX_EVENTS } from '@/engine/tracer';
import { validateInput } from '@/engine/validate';
import type { InputSchema } from '@/engine/registry';

/**
 * The Edit panel always checked what it typed. A link never checked anything: `decodeShare`
 * returns any JSON object and the store ran it. What that allowed was not a slow page — bubble
 * sort at n=200 emits 49,555 events and a 253 MB trace, and at n=400 the run did not finish in
 * four minutes — so these hold the door that was open.
 */

const schema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 2, max: 8 },
      range: [1, 9],
    } as InputSchema['fields'][number],
  ],
};

describe('an input is measured against the schema that declares it', () => {
  it('accepts what the schema allows', () => {
    expect(validateInput(schema, { values: [1, 9, 4] })).toBeNull();
  });

  it('refuses a list longer than the page says it takes', () => {
    expect(validateInput(schema, { values: Array.from({ length: 9 }, () => 1) })).toMatch(
      /between 2 and 8/,
    );
  });

  it('refuses values outside the range, and non-integers', () => {
    expect(validateInput(schema, { values: [1, 10] })).toMatch(/outside the allowed range/);
    expect(validateInput(schema, { values: [1, 2.5] })).toMatch(/not an integer/);
    expect(validateInput(schema, { values: [1, '2'] })).toMatch(/not an integer/);
  });

  it('refuses something that is not a set of fields at all', () => {
    for (const bad of [null, 42, 'values', [1, 2, 3]]) {
      expect(validateInput(schema, bad), JSON.stringify(bad)).not.toBeNull();
    }
  });

  it('lets a field it does not carry alone, so an older link still opens', () => {
    // Pages gain and lose optional fields; a link written against last month's page should still
    // draw something rather than refuse outright.
    expect(validateInput(schema, { somethingElse: 3 })).toBeNull();
  });

  it('refuses a string far longer than any page reads', () => {
    expect(validateInput(schema, { text: 'x'.repeat(5000) })).toMatch(/far longer/);
  });
});

describe('the link that could take the tab down', () => {
  it('refuses the largest array a link can carry, for every array page', () => {
    // The measured attack: `MAX_INPUT_CHARS` caps the encoding, not the input, so a link can
    // carry about 1,550 values. Every page with an array field has to refuse that.
    const values = Array.from({ length: 1550 }, (_, i) => (i * 37) % 90);
    const encoded = encodeInput({ values });
    expect(encoded, 'a link really can carry this').not.toBeNull();
    expect((encoded ?? '').length).toBeLessThanOrEqual(MAX_INPUT_CHARS);

    let checked = 0;
    for (const meta of registry.all) {
      const field = meta.inputSchema.fields.find((f) => f.kind === 'intArray');
      if (field?.kind !== 'intArray' || field.size.max >= values.length) continue;
      checked++;
      // Under the page's own key, and under a key it has never heard of: the second is the one
      // `list-merge-two` exposed, whose fields are `left` and `right`.
      expect(validateInput(meta.inputSchema, { [field.key]: values }), meta.id).not.toBeNull();
      expect(
        validateInput(meta.inputSchema, { values }),
        `${meta.id} under a stray key`,
      ).not.toBeNull();
    }
    expect(checked, 'array pages checked').toBeGreaterThan(30);
  });

  it('stops a runaway trace even where no schema field bounds it', () => {
    // The backstop behind the validator: the largest legitimate trace in the catalogue is bubble
    // sort at 4,438 events, run at the top of its own declared size.
    expect(MAX_EVENTS).toBeGreaterThan(4438 * 2);
    expect(MAX_EVENTS).toBeLessThan(49555);
  });
});
