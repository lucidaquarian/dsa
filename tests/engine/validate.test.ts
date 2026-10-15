import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { encodeInput, MAX_INPUT_CHARS } from '@/engine/share';
import { MAX_EVENTS } from '@/engine/tracer';
import { checkGraph, clampInt, completeInput, validateInput } from '@/engine/validate';
import type { GraphField, InputSchema } from '@/engine/registry';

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

/**
 * A `graph` field's shape, not only its size.
 *
 * Size was checked here from the start, because size is what makes a trace enormous. Shape is the
 * half that was missing, and it is the one that produces a wrong answer rather than a slow one:
 * `bellman-ford`, `spfa` and `johnson` declare `directed: true` and relax every edge one way,
 * which is right for a directed graph and silently wrong for an undirected one — they publish the
 * directed distances with nothing to say the graph was not the graph they were handed.
 */
/**
 * `clampInt` and the whole-input rule: the two things `validateInput`'s forgiveness needs.
 *
 * A declared field the input does not mention is deliberately legal, so that a link written
 * against an older version of a page still opens — which leaves every `run` to make something of
 * `undefined`. The catalogue's usual `Math.max(min, Math.min(max, Math.round(value)))` makes
 * nothing of it: every comparison with NaN is false, so NaN passes through both bounds. Four
 * pages then never answered at all.
 */
describe('a number clamped for a field that may be missing', () => {
  it('falls back when there is no usable number', () => {
    expect(clampInt(undefined, 1, 9, 4)).toBe(4);
    expect(clampInt(Number.NaN, 1, 9, 4)).toBe(4);
    expect(clampInt(Number.POSITIVE_INFINITY, 1, 9, 4)).toBe(4);
    expect(clampInt(Number.NEGATIVE_INFINITY, 1, 9, 4)).toBe(4);
    expect(clampInt('7', 1, 9, 4)).toBe(4);
    expect(clampInt(null, 1, 9, 4)).toBe(4);
    expect(clampInt({}, 1, 9, 4)).toBe(4);
    // The fallback defaults to the minimum rather than to zero, which may be outside the range.
    expect(clampInt(undefined, 3, 9)).toBe(3);
  });

  it('rounds and bounds a number it can use', () => {
    expect(clampInt(5, 1, 9, 4)).toBe(5);
    expect(clampInt(5.4, 1, 9, 4)).toBe(5);
    expect(clampInt(5.6, 1, 9, 4)).toBe(6);
    expect(clampInt(-20, 1, 9, 4)).toBe(1);
    expect(clampInt(400, 1, 9, 4)).toBe(9);
    expect(clampInt(0, 0, 255, 1)).toBe(0);
  });

  it('never returns something a loop cannot leave', () => {
    for (const value of [undefined, Number.NaN, 'x', {}, [], true, Number.POSITIVE_INFINITY]) {
      const n = clampInt(value, 2, 16, 8);
      expect(Number.isFinite(n), JSON.stringify(value) ?? 'undefined').toBe(true);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(16);
    }
  });
});

describe('a rule about the input as a whole', () => {
  const schema: InputSchema = {
    fields: [
      { kind: 'int', key: 'low', label: 'Window from', range: [2, 900], default: 240 },
      { kind: 'int', key: 'high', label: 'Window to', range: [3, 920], default: 299 },
    ],
    check: (input) => {
      const low = input.low;
      const high = input.high;
      if (typeof low !== 'number' || typeof high !== 'number') return null;
      return high - low > 50 ? 'too wide' : null;
    },
  };

  it('is checked, and only after every field has had its say', () => {
    expect(validateInput(schema, { low: 2, high: 40 })).toBeNull();
    expect(validateInput(schema, { low: 2, high: 400 })).toBe('too wide');
    // A field out of its own range says so, rather than complaining about the pair: the field's
    // message names the bound the reader has to change.
    expect(validateInput(schema, { low: 2, high: 9000 })).toMatch(/Window to/);
    // And a schema without a rule is unaffected.
    expect(validateInput({ fields: schema.fields }, { low: 2, high: 400 })).toBeNull();
  });
});

describe('a graph is measured against what its field declares', () => {
  const field = (over: Partial<GraphField> = {}): GraphField => ({
    kind: 'graph',
    key: 'graph',
    label: 'Graph',
    kinds: ['connected'],
    size: { min: 3, max: 6, default: 4 },
    ...over,
  });

  const graph = (over: Record<string, unknown> = {}) => ({
    directed: false,
    weighted: false,
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
    ],
    ...over,
  });

  it('accepts a graph that keeps to the field', () => {
    expect(checkGraph(field(), graph())).toBeNull();
    expect(checkGraph(field({ directed: false }), graph())).toBeNull();
    // A field that declares nothing about direction or weight constrains neither.
    expect(checkGraph(field(), graph({ directed: true, weighted: true }))).toBeNull();
  });

  it('refuses something that is not a graph at all', () => {
    expect(checkGraph(field(), null)).toMatch(/is not a graph/);
    expect(checkGraph(field(), 7)).toMatch(/is not a graph/);
    expect(checkGraph(field(), graph({ edges: [1] }))).toMatch(/malformed edge/);
  });

  it('still refuses more nodes than the page can draw', () => {
    const nodes = Array.from({ length: 7 }, (_, i) => ({ id: `n${String(i)}` }));
    expect(checkGraph(field(), graph({ nodes, edges: [] }))).toMatch(/at most 6 nodes/);
  });

  /**
   * The other end of the same bound, which nothing checked. Nine pages crashed on a graph with
   * no nodes or with one: four flow pages asked the tracer for the label of `ids[0] ?? ''`,
   * `topological-sort-kahn` armed a step its empty loop never emitted, `dinic` sent Infinity
   * from a source that was also the sink and never finished, and `spfa` called a graph with no
   * arcs a negative cycle. Every one of those inputs was below the page's own declared minimum.
   */
  it('refuses fewer nodes than the page draws', () => {
    expect(checkGraph(field(), graph({ nodes: [], edges: [] }))).toMatch(/at least 3 nodes/);
    expect(checkGraph(field(), graph({ nodes: [{ id: 'a' }], edges: [] }))).toMatch(
      /at least 3 nodes/,
    );
    expect(checkGraph(field(), graph({ nodes: [{ id: 'a' }, { id: 'b' }], edges: [] }))).toMatch(
      /at least 3 nodes/,
    );
    // Exactly the minimum is not fewer than the minimum.
    expect(checkGraph(field(), graph())).toBeNull();
    // And the message agrees with itself when the minimum is one.
    expect(checkGraph(field({ size: { min: 1, max: 6, default: 4 } }), graph({ nodes: [] }))).toBe(
      'Graph needs at least 1 node.',
    );
  });

  it('refuses a direction the page does not take', () => {
    expect(checkGraph(field({ directed: true }), graph({ directed: false }))).toMatch(
      /must be directed/,
    );
    expect(checkGraph(field({ directed: false }), graph({ directed: true }))).toMatch(
      /must be undirected/,
    );
  });

  /**
   * Deliberately not refused. Both the reducer and the tracer default a missing weight to 1, so an
   * unweighted graph on a weighted page animates correctly as hop counts — and `dag-shortest-path`
   * ships one as a preset, which is how the first draft of this check was found to be too strict.
   */
  it('allows an unweighted graph on a weighted page, because the weight defaults to one', () => {
    expect(checkGraph(field({ weighted: true }), graph({ weighted: false }))).toBeNull();
  });

  it('refuses a weight outside the declared range', () => {
    const f = field({ weighted: true, weightRange: [1, 9] });
    const g = (w: number) => graph({ weighted: true, edges: [{ from: 'a', to: 'b', weight: w }] });
    expect(checkGraph(f, g(5))).toBeNull();
    expect(checkGraph(f, g(10))).toMatch(/outside 1 to 9/);
    expect(checkGraph(f, g(-1))).toMatch(/outside 1 to 9/);
  });

  /**
   * The editor and the generator both build a simple graph, so every page's `neighbors()` and
   * `edgeBetween()` are written for one. A loop would be counted once where the convention says
   * twice, and a repeated pair would make `edgeBetween()` answer with whichever copy came first.
   */
  it('refuses a self-loop and a pair joined twice', () => {
    expect(checkGraph(field(), graph({ edges: [{ from: 'a', to: 'a' }] }))).toMatch(
      /cannot link a node to itself/,
    );
    expect(
      checkGraph(
        field(),
        graph({
          edges: [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'a' },
          ],
        }),
      ),
    ).toMatch(/joined twice/);
    // Directed, those two are different edges and both are allowed.
    expect(
      checkGraph(
        field({ directed: true }),
        graph({
          directed: true,
          edges: [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'a' },
          ],
        }),
      ),
    ).toBeNull();
  });

  it('refuses an edge to a node the graph does not contain', () => {
    expect(checkGraph(field(), graph({ edges: [{ from: 'a', to: 'z' }] }))).toMatch(
      /does not contain/,
    );
  });

  it('is the check `validateInput` runs for a graph field', () => {
    // Two doors, one checker. If these drift, a link can carry what the panel refuses.
    const schemaWithGraph: InputSchema = { fields: [field({ directed: true })] };
    expect(validateInput(schemaWithGraph, { graph: graph({ directed: false }) })).toMatch(
      /must be directed/,
    );
    expect(validateInput(schemaWithGraph, { graph: graph({ directed: true }) })).toBeNull();
    // A field the input does not mention stays not an error, as it was before.
    expect(validateInput(schemaWithGraph, {})).toBeNull();
  });

  it('holds every page in the catalogue to its own graph field', () => {
    // The generator is the other door, and it has to pass the checker it shares with the panel.
    const offenders: string[] = [];
    let checked = 0;
    for (const meta of registry.all) {
      const f = meta.inputSchema.fields.find((x) => x.kind === 'graph');
      if (f?.kind !== 'graph') continue;
      for (const seed of [1, 4, 9]) {
        const input = meta.generateInput(seed) as Record<string, unknown>;
        const value = input[f.key];
        if (value === undefined) continue;
        checked++;
        const wrong = checkGraph(f, value);
        if (wrong !== null) offenders.push(`${meta.id} seed ${String(seed)}: ${wrong}`);
      }
    }
    expect(offenders.sort()).toEqual([]);
    // 55 pages take a graph, over three seeds each. If this falls the sweep is checking fewer
    // pages than it reads as checking.
    expect(checked).toBeGreaterThanOrEqual(150);
  });
});

/**
 * A shared input, completed from its own seed.
 *
 * `validateInput` has nothing to say about a field the input omits — there is no value to
 * measure — so an input with a hole in it went to the page, and the page did what it did.
 * Measured over the catalogue: of the 498 (page, declared field) pairs, 0 are refused for a
 * missing field, 176 cope because the page has a default of its own, and 322 throw, on 253 of
 * the 299 pages. Refusing would have broken the 176; completing breaks none.
 */
describe('completing a shared input', () => {
  it('lets the keys the link gives win, and fills the rest from the seed', () => {
    expect(completeInput({ values: [1, 2], target: 5 }, { target: 9 })).toEqual({
      values: [1, 2],
      target: 9,
    });
  });

  it('keeps a key the seed does not have, so an older link is not silently trimmed', () => {
    expect(completeInput({ values: [1] }, { values: [2], mode: 'wide' })).toEqual({
      values: [2],
      mode: 'wide',
    });
  });

  it('passes anything that is not a plain object straight through, for validate to refuse', () => {
    // Merging into these would invent a shape no page declares, and the refusal that follows is
    // a sentence about the input rather than a crash inside a page.
    expect(completeInput({ values: [1] }, [3, 4])).toEqual([3, 4]);
    expect(completeInput({ values: [1] }, 'values=3')).toBe('values=3');
    expect(completeInput({ values: [1] }, null)).toBeNull();
    expect(completeInput(null, { values: [2] })).toEqual({ values: [2] });
  });

  it('changes nothing about a whole input, which is what every link this app writes carries', () => {
    const whole = { values: [4, 2], target: 2 };
    expect(completeInput({ values: [9, 9], target: 9 }, whole)).toEqual(whole);
  });
});

describe('a link that leaves a declared field out', () => {
  it('runs on every page, rather than reaching the page with a hole in it', () => {
    const broken: string[] = [];
    let checked = 0;
    for (const meta of registry.all) {
      const seeded = meta.generateInput(1) as Record<string, unknown>;
      for (const field of meta.inputSchema.fields) {
        if (!(field.key in seeded)) continue;
        // Built by filtering rather than deleting: the same input minus one declared field.
        const partial = Object.fromEntries(
          Object.entries(seeded).filter(([key]) => key !== field.key),
        );
        checked++;
        const completed = completeInput(seeded, partial);
        const invalid = validateInput(meta.inputSchema, completed);
        if (invalid !== null) {
          broken.push(`${meta.id} without ${field.key}: ${invalid}`);
          continue;
        }
        try {
          meta.run(completed);
        } catch (err) {
          broken.push(
            `${meta.id} without ${field.key}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }
    expect(broken.sort()).toEqual([]);
    // The matrix the measurement above is about. If this falls the sweep has stopped covering
    // the pairs it reads as covering.
    expect(checked).toBeGreaterThanOrEqual(450);
  });
});
