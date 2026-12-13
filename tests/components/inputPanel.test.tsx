import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { InputPanel, asRecord, parseIntArray } from '@/components/InputPanel';
import type { InputSchema } from '@/engine/registry';
import type { IntArrayField } from '@/engine/registry';
import { useSessionStore } from '@/store/sessionStore';

const field: IntArrayField = {
  kind: 'intArray',
  key: 'values',
  label: 'Values',
  size: { min: 2, max: 5, default: 3 },
  range: [1, 9],
};

describe('parseIntArray', () => {
  it('accepts values within size and range', () => {
    expect(parseIntArray('3, 1 9', field)).toEqual({ values: [3, 1, 9] });
  });

  it('rejects wrong counts, non-integers, and out-of-range values', () => {
    expect(parseIntArray('1', field)).toMatchObject({ error: /between 2 and 5/ });
    expect(parseIntArray('1, x', field)).toMatchObject({ error: /not an integer/ });
    expect(parseIntArray('1, 2.5', field)).toMatchObject({ error: /not an integer/ });
    expect(parseIntArray('1, 12', field)).toMatchObject({
      error: /outside the allowed range 1 to 9/,
    });
    expect(parseIntArray('0, 3', field)).toMatchObject({ error: /outside/ });
  });

  it('enforces distinct and sorted when the field asks for them', () => {
    expect(parseIntArray('2, 2', { ...field, distinct: true })).toMatchObject({
      error: /distinct/,
    });
    expect(parseIntArray('3, 2', { ...field, sorted: true })).toMatchObject({ error: /ascending/ });
    expect(parseIntArray('2, 3', { ...field, sorted: true, distinct: true })).toEqual({
      values: [2, 3],
    });
  });
});

describe('asRecord', () => {
  it('returns an empty record for null and non-objects', () => {
    expect(asRecord(null)).toEqual({});
    expect(asRecord(undefined)).toEqual({});
    expect(asRecord(4)).toEqual({});
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });
});

/**
 * The panel, in the only mode it has.
 *
 * It used to have two: a standalone card in the rail, where a typed value applied the moment the
 * box lost focus, and the staged mode the popover uses. The rail is gone, so the standalone mode
 * had no caller and these tests were exercising a path no reader could reach — and asserting the
 * old contract while they did it. The harness below supplies the staging the popover supplies and
 * prints what was staged, so what the tests read is what the panel handed over.
 *
 * The division under test: a typed field stages and waits for Run; a control that cannot produce
 * an illegal value — the size slider, a graph kind or preset, a select — still acts at once,
 * because watching it change is the point of it.
 */
function Harness({ schema }: { schema: InputSchema }) {
  const [staged, setStaged] = useState<Record<string, unknown>>({});
  return (
    <>
      <InputPanel
        schema={schema}
        staging={{
          staged,
          stage: (key, value) => {
            setStaged((prev) => ({ ...prev, [key]: value }));
          },
        }}
      />
      <pre data-testid="staged">{JSON.stringify(staged)}</pre>
    </>
  );
}

const staged = (): Record<string, unknown> =>
  JSON.parse(screen.getByTestId('staged').textContent ?? '{}') as Record<string, unknown>;

const stored = (key: string): unknown => asRecord(useSessionStore.getState().input)[key];

describe('a typed field stages, and says why it will not', () => {
  beforeEach(async () => {
    await useSessionStore.getState().select('linear-search', 1);
  });

  it('stages a valid target without running it', () => {
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    const before = stored('target');
    const trace = useSessionStore.getState().trace;
    render(<Harness schema={schema} />);
    const box = screen.getByRole('spinbutton', { name: 'Target' });
    fireEvent.change(box, { target: { value: '7' } });
    fireEvent.blur(box);
    expect(staged()).toEqual({ target: 7 });
    // Nothing ran: the store still holds the input the drawing was made from.
    expect(stored('target')).toBe(before);
    expect(useSessionStore.getState().trace).toBe(trace);
  });

  it('stages nothing when the value is out of range, and says so beside the field', () => {
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    render(<Harness schema={schema} />);
    const box = screen.getByRole('spinbutton', { name: 'Target' });
    fireEvent.change(box, { target: { value: '500' } });
    fireEvent.blur(box);
    expect(screen.getByRole('alert')).toHaveTextContent('outside the allowed range');
    expect(staged()).toEqual({});
  });

  it('stages a string field on blur', async () => {
    await useSessionStore.getState().select('balanced-brackets', 1);
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    render(<Harness schema={schema} />);
    const box = screen.getByRole('textbox', { name: 'Expression' });
    fireEvent.change(box, { target: { value: '([)]' } });
    fireEvent.blur(box);
    expect(staged()).toEqual({ expression: '([)]' });
    expect(stored('expression')).not.toBe('([)]');
  });
});

describe('a control that cannot be wrong acts at once', () => {
  it('regenerates the graph when the kind changes, and offers presets', async () => {
    const field = {
      kind: 'graph' as const,
      key: 'graph',
      label: 'Graph',
      kinds: ['connected' as const, 'dag' as const],
      presets: ['classic-7'],
      size: { min: 3, max: 10, default: 6 },
    };
    await useSessionStore.getState().select('bubble-sort', 1);
    render(<Harness schema={{ fields: [field] }} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Graph' }), { target: { value: 'dag' } });
    expect((stored('graph') as { directed: boolean }).directed).toBe(true);
    expect(stored('graphKind')).toBe('dag');
    fireEvent.change(screen.getByRole('combobox', { name: 'Graph' }), {
      target: { value: 'preset:classic-7' },
    });
    expect((stored('graph') as { nodes: unknown[] }).nodes).toHaveLength(7);
    // Immediate, so there is nothing waiting to be run.
    expect(staged()).toEqual({});
  });

  it('applies a select field immediately', async () => {
    await useSessionStore.getState().select('linked-list-insert', 1);
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    render(<Harness schema={schema} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Position' }), {
      target: { value: 'tail' },
    });
    expect(stored('position')).toBe('tail');
    expect(staged()).toEqual({});
  });

  it('applies the size slider immediately, and leaves no staged text behind it', async () => {
    await useSessionStore.getState().select('bubble-sort', 1);
    render(<Harness schema={{ fields: [{ ...field, size: { min: 2, max: 60, default: 16 } }] }} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Values size' }), {
      target: { value: '8' },
    });
    expect(stored('values')).toHaveLength(8);
    expect(staged()).toEqual({});
  });
});

describe('the values editor', () => {
  beforeEach(async () => {
    await useSessionStore.getState().select('bubble-sort', 1);
  });

  const wide = { ...field, size: { min: 2, max: 60, default: 16 } };

  it('is open, because the popover it sits in was opened to edit', () => {
    render(<Harness schema={{ fields: [wide] }} />);
    expect(screen.getByRole('textbox', { name: 'Values' })).toBeInTheDocument();
    // The Edit disclosure and the static line of values belonged to the panel in the rail.
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByTestId('input-values')).toBeNull();
  });

  it('shows the values that ran, and then the ones typed over them', () => {
    render(<Harness schema={{ fields: [wide] }} />);
    const box = screen.getByRole('textbox', { name: 'Values' });
    expect(box).toHaveValue((stored('values') as number[]).join(', '));
    fireEvent.change(box, { target: { value: '3, 1, 2' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(staged()).toEqual({ values: [3, 1, 2] });
    expect(screen.getByRole('textbox', { name: 'Values' })).toHaveValue('3, 1, 2');
  });

  it('shows an error and stages nothing when the values are invalid', () => {
    const trace = useSessionStore.getState().trace;
    render(<Harness schema={{ fields: [wide] }} />);
    const box = screen.getByRole('textbox', { name: 'Values' });
    fireEvent.change(box, { target: { value: '5, 500' } });
    fireEvent.blur(box);
    expect(screen.getByRole('alert')).toHaveTextContent('outside the allowed range');
    expect(staged()).toEqual({});
    expect(useSessionStore.getState().trace).toBe(trace);
  });

  it('follows the session input when something else changes it', () => {
    render(<Harness schema={{ fields: [wide] }} />);
    const box = screen.getByRole('textbox', { name: 'Values' });
    fireEvent.change(box, { target: { value: '9, 9, 9' } });
    act(() => {
      useSessionStore.getState().regenerate();
    });
    const fresh = screen.getByRole('textbox', { name: 'Values' });
    expect(fresh).toHaveValue((stored('values') as number[]).join(', '));
    expect(fresh).not.toHaveValue('9, 9, 9');
  });

  it('does not crash when the session input is not an object', () => {
    useSessionStore.setState({ input: null });
    render(<Harness schema={{ fields: [field] }} />);
    const box = screen.getByRole('textbox', { name: 'Values' });
    fireEvent.change(box, { target: { value: '4, 2' } });
    fireEvent.blur(box);
    expect(staged()).toEqual({ values: [4, 2] });
  });
});
