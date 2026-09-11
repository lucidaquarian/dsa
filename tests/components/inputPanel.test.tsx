import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { InputPanel, asRecord, parseIntArray } from '@/components/InputPanel';
import type { IntArrayField } from '@/engine/registry';
import type { Trace } from '@/engine/trace';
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

describe('InputPanel int field', () => {
  beforeEach(() => {
    useSessionStore.getState().select('linear-search', 1);
  });

  it('applies a valid target and rejects an out-of-range one', () => {
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    render(<InputPanel schema={schema} />);
    const box = screen.getByRole('spinbutton', { name: 'Target' });
    fireEvent.change(box, { target: { value: '7' } });
    fireEvent.blur(box);
    expect(asRecord(useSessionStore.getState().input).target).toBe(7);
    const again = screen.getByRole('spinbutton', { name: 'Target' });
    fireEvent.change(again, { target: { value: '500' } });
    fireEvent.blur(again);
    expect(screen.getByRole('alert')).toHaveTextContent('outside the allowed range');
    expect(asRecord(useSessionStore.getState().input).target).toBe(7);
  });
});

describe('InputPanel graph field', () => {
  it('regenerates the graph when the kind changes and offers presets', () => {
    const field = {
      kind: 'graph' as const,
      key: 'graph',
      label: 'Graph',
      kinds: ['connected' as const, 'dag' as const],
      presets: ['classic-7'],
      size: { min: 3, max: 10, default: 6 },
    };
    useSessionStore.getState().select('bubble-sort', 1);
    render(<InputPanel schema={{ fields: [field] }} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Graph' }), { target: { value: 'dag' } });
    const after = asRecord(useSessionStore.getState().input);
    expect((after.graph as { directed: boolean }).directed).toBe(true);
    expect(after.graphKind).toBe('dag');
    fireEvent.change(screen.getByRole('combobox', { name: 'Graph' }), {
      target: { value: 'preset:classic-7' },
    });
    expect(
      (asRecord(useSessionStore.getState().input).graph as { nodes: unknown[] }).nodes,
    ).toHaveLength(7);
  });
});

describe('InputPanel string and select fields', () => {
  it('applies a string field on blur', () => {
    useSessionStore.getState().select('balanced-brackets', 1);
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    render(<InputPanel schema={schema} />);
    const box = screen.getByRole('textbox', { name: 'Expression' });
    fireEvent.change(box, { target: { value: '([)]' } });
    fireEvent.blur(box);
    expect(asRecord(useSessionStore.getState().input).expression).toBe('([)]');
  });

  it('applies a select field immediately', () => {
    useSessionStore.getState().select('linked-list-insert', 1);
    const schema = useSessionStore.getState().algorithm?.inputSchema;
    if (!schema) throw new Error('missing schema');
    render(<InputPanel schema={schema} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Position' }), {
      target: { value: 'tail' },
    });
    expect(asRecord(useSessionStore.getState().input).position).toBe('tail');
  });
});

/**
 * The values editor sits behind an Edit button, so every test that types into it opens it
 * first. The panel is the foot of the algorithm page's rail, under the narration and the code,
 * and a two-row textarea there read as the loudest thing in the card by sheer area.
 */
function openEditor(): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  return screen.getByRole('textbox', { name: 'Values' });
}

describe('InputPanel', () => {
  beforeEach(() => {
    useSessionStore.getState().select('bubble-sort', 1);
  });

  it('shows the values as text until asked to edit them', () => {
    render(
      <InputPanel schema={{ fields: [{ ...field, size: { min: 2, max: 60, default: 16 } }] }} />,
    );
    expect(screen.queryByRole('textbox', { name: 'Values' })).toBeNull();
    const values = asRecord(useSessionStore.getState().input).values;
    expect(screen.getByTestId('input-values')).toHaveTextContent((values as number[]).join(' '));
    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(edit).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(edit);
    expect(screen.getByRole('textbox', { name: 'Values' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('offers no Edit button where there are no values to edit', () => {
    // A size slider or a select is one row that says what it does; hiding it would cost a click
    // for nothing.
    render(
      <InputPanel
        schema={{ fields: [{ kind: 'int', key: 'n', label: 'N', range: [1, 9], default: 4 }] }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows an error and keeps the trace when edited values are invalid', () => {
    const before = useSessionStore.getState().trace;
    render(
      <InputPanel schema={{ fields: [{ ...field, size: { min: 2, max: 60, default: 16 } }] }} />,
    );
    const box = openEditor();
    fireEvent.change(box, { target: { value: '5, 500' } });
    fireEvent.blur(box);
    expect(screen.getByRole('alert')).toHaveTextContent('outside the allowed range');
    expect(useSessionStore.getState().trace).toBe(before);
  });

  it('applies valid edited values and re-runs the algorithm', () => {
    render(
      <InputPanel schema={{ fields: [{ ...field, size: { min: 2, max: 60, default: 16 } }] }} />,
    );
    const box = openEditor();
    fireEvent.change(box, { target: { value: '3, 1, 2' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    const { input, trace } = useSessionStore.getState();
    expect(input).toEqual({ values: [3, 1, 2] });
    expect((trace as Trace<'array'>).initial.elements.map((e) => e.value)).toEqual([3, 1, 2]);
  });

  it('discards un-applied edits when the session is regenerated', () => {
    render(
      <InputPanel schema={{ fields: [{ ...field, size: { min: 2, max: 60, default: 16 } }] }} />,
    );
    const box = openEditor();
    fireEvent.change(box, { target: { value: '9, 9, 9' } });
    act(() => {
      useSessionStore.getState().regenerate();
    });
    const fresh = screen.getByRole('textbox', { name: 'Values' });
    expect(fresh).toHaveValue(
      asRecord(useSessionStore.getState().input).values?.toString().replaceAll(',', ', '),
    );
    expect(fresh).not.toHaveValue('9, 9, 9');
  });

  it('does not crash when the session input is not an object', () => {
    useSessionStore.setState({ input: null });
    render(<InputPanel schema={{ fields: [field] }} />);
    const box = openEditor();
    fireEvent.change(box, { target: { value: '4, 2' } });
    fireEvent.blur(box);
    expect(useSessionStore.getState().input).toEqual({ values: [4, 2] });
  });
});
