import { describe, expect, it } from 'vitest';
import { createRegistry, defineAlgorithm, sourceLines } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';

const demo = defineAlgorithm({
  id: 'demo',
  name: 'Demo',
  category: 'sorting',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(1)' },
  tags: [],
  source: { ts: 'line one\nline two\n' },
  inputSchema: { fields: [] },
  generateInput: () => [1],
  run: (input: number[]) => {
    const t = ArrayTracer.fromValues(input);
    t.line(1).note('hi');
    return t.finish();
  },
});

describe('registry', () => {
  it('looks up by id and groups by category in canonical order', () => {
    const other = { ...demo, id: 'other', category: 'searching' as const };
    const reg = createRegistry([other, demo]);
    expect(reg.byId('demo')?.name).toBe('Demo');
    expect(reg.byId('missing')).toBeUndefined();
    expect(reg.byCategory().map((g) => g.category)).toEqual(['sorting', 'searching']);
  });

  it('rejects duplicate ids', () => {
    expect(() => createRegistry([demo, demo])).toThrow(/Duplicate/);
  });

  it('runs an algorithm from generated input through the erased registry type', () => {
    const reg = createRegistry([demo]);
    const meta = reg.byId('demo');
    if (!meta) throw new Error('missing');
    const trace = meta.run(meta.generateInput(1));
    expect(trace.events[0]).toMatchObject({ type: 'note', line: 1 });
  });

  it('sourceLines drops a single trailing newline only', () => {
    expect(sourceLines('a\nb\n')).toEqual(['a', 'b']);
    expect(sourceLines('a\nb')).toEqual(['a', 'b']);
    expect(sourceLines('a\n\n')).toEqual(['a', '']);
  });
});
