import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { applyHashEvent, createHashSnapshot } from '@/engine/reducers/hash';
import { HashTableRenderer } from '@/renderers/HashTableRenderer';

describe('HashTableRenderer', () => {
  it('renders chaining buckets with entries, highlights, a pointer, and the inserted entry active', () => {
    let s = createHashSnapshot(4, 'chaining');
    s = applyHashEvent(s, { type: 'insert', slot: 1, key: 'a', value: 1 });
    s = applyHashEvent(s, { type: 'insert', slot: 1, key: 'b' });
    s = applyHashEvent(s, { type: 'insert', slot: 3, key: 'c' });
    s = applyHashEvent(s, { type: 'highlightSlot', slots: [3], style: 'found' });
    s = applyHashEvent(s, { type: 'highlightEntry', keys: ['a'], style: 'visited' });
    s = applyHashEvent(s, { type: 'pointer', name: 'h', slot: 1 });
    render(
      <HashTableRenderer
        snapshot={s}
        event={{ type: 'insert', slot: 1, key: 'b' }}
        width={400}
        height={200}
      />,
    );
    expect(screen.getByTestId('hash-renderer').dataset.mode).toBe('chaining');
    const slots = screen.getAllByTestId('slot');
    expect(slots).toHaveLength(4);
    expect(slots[3]?.dataset.state).toBe('found');
    const entries = screen.getAllByTestId('entry');
    expect(entries.map((e) => e.dataset.key)).toEqual(['a', 'b', 'c']);
    expect(entries[0]?.dataset.state).toBe('visited');
    expect(entries[0]).toHaveTextContent('a: 1');
    expect(entries[1]?.dataset.state).toBe('active');
    expect(screen.getByTestId('pointer')).toHaveTextContent('h');
  });

  it('renders open addressing slots with a tombstone, probe arrows, and a pointer', () => {
    let s = createHashSnapshot(6, 'open');
    s = applyHashEvent(s, { type: 'insert', slot: 2, key: 'x' });
    s = applyHashEvent(s, { type: 'insert', slot: 3, key: 'y' });
    s = applyHashEvent(s, { type: 'remove', slot: 3, key: 'y' });
    s = applyHashEvent(s, { type: 'pointer', name: 'i', slot: 4 });
    const { container } = render(
      <HashTableRenderer
        snapshot={s}
        event={{ type: 'probe', slots: [2, 3, 4] }}
        width={400}
        height={120}
      />,
    );
    expect(screen.getByTestId('hash-renderer').dataset.mode).toBe('open');
    const slots = screen.getAllByTestId('slot');
    expect(slots).toHaveLength(6);
    expect(slots[3]?.dataset.tombstone).toBe('true');
    expect(slots[3]).toHaveTextContent('✕');
    expect(slots[2]?.dataset.state).toBe('compare');
    expect(slots[4]?.dataset.state).toBe('active');
    expect(container.querySelectorAll('[data-testid="probe-arrow"]')).toHaveLength(2);
    expect(screen.getByTestId('pointer')).toHaveTextContent('i');
    expect(screen.getAllByTestId('entry')).toHaveLength(1);
  });

  it('handles an empty table and zero sizes', () => {
    const s = createHashSnapshot(1, 'chaining');
    render(<HashTableRenderer snapshot={s} event={null} width={0} height={0} />);
    expect(screen.getByText('Empty table')).toBeTruthy();
  });
});

describe('HashTableRenderer event styling', () => {
  it('marks the removed slot as error and the updated entry as active, and shows key: value in open mode', () => {
    let s = createHashSnapshot(3, 'open');
    s = applyHashEvent(s, { type: 'insert', slot: 0, key: 'x', value: 5 });
    s = applyHashEvent(s, { type: 'insert', slot: 2, key: 'y' });
    s = applyHashEvent(s, { type: 'remove', slot: 2, key: 'y' });
    const { unmount } = render(
      <HashTableRenderer
        snapshot={s}
        event={{ type: 'remove', slot: 2, key: 'y' }}
        width={300}
        height={100}
      />,
    );
    let slots = screen.getAllByTestId('slot');
    expect(slots[2]?.dataset.state).toBe('error');
    expect(screen.getByTestId('entry')).toHaveTextContent('x: 5');
    unmount();
    render(
      <HashTableRenderer
        snapshot={s}
        event={{ type: 'setValue', slot: 0, key: 'x', value: 5 }}
        width={300}
        height={100}
      />,
    );
    slots = screen.getAllByTestId('slot');
    expect(slots[0]?.dataset.state).toBe('active');
  });
});
