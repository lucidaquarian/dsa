import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { ordinal } from '@/pages/RacePage';

const laneNames = () =>
  screen.getAllByTestId('race-lane').map((el) => within(el).getByRole('heading').textContent);

describe('race page', () => {
  it('renders one lane per selected algorithm with its stats at the start', () => {
    render(<App initialPath="/race?seed=5&size=8&algos=bubble-sort,quick-sort" />);
    expect(screen.getByRole('heading', { name: 'Sorting race' })).toBeInTheDocument();
    expect(laneNames()).toEqual(['Bubble sort', 'Quick sort (Lomuto)']);
    const chips = within(screen.getByRole('group', { name: 'Algorithms' })).getAllByRole('button');
    expect(chips.map((c) => c.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'true',
    ]);
    const lane = screen.getAllByTestId('race-lane')[0];
    if (!lane) throw new Error('no lane');
    expect(within(lane).getByTestId('lane-step')).toHaveTextContent(/^0 \/ \d+$/);
    expect(within(lane).getByRole('progressbar', { name: 'Bubble sort progress' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
    expect(screen.getByRole('slider', { name: 'Size' })).toHaveValue('8');
    expect(screen.queryByTestId('lane-place')).not.toBeInTheDocument();
  });

  it('adds and removes lanes with the chips and never removes the last one', () => {
    render(<App initialPath="/race?seed=5&algos=bubble-sort" />);
    expect(laneNames()).toEqual(['Bubble sort']);
    const group = screen.getByRole('group', { name: 'Algorithms' });
    expect(within(group).getByRole('button', { name: 'Bubble sort' })).toBeDisabled();
    fireEvent.click(within(group).getByRole('button', { name: 'Merge sort' }));
    expect(laneNames()).toEqual(['Bubble sort', 'Merge sort']);
    expect(within(group).getByRole('button', { name: 'Bubble sort' })).toBeEnabled();
    fireEvent.click(within(group).getByRole('button', { name: 'Bubble sort' }));
    expect(laneNames()).toEqual(['Merge sort']);
  });

  it('steps, finishes with places for every lane, and restarts', () => {
    render(<App initialPath="/race?seed=5&size=6" />);
    expect(laneNames()).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    const steps = screen.getAllByTestId('lane-step').map((el) => el.textContent);
    expect(steps.some((s) => s?.startsWith('1 /'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const placesShown = screen.getAllByTestId('lane-place').map((el) => el.textContent);
    expect([...placesShown].sort()).toEqual(['1st', '2nd', '3rd', '4th', '5th']);
    expect(screen.getByTestId('race-results')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    expect(screen.queryByTestId('lane-place')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled();
  });

  it('answers the keyboard and the size slider', () => {
    render(<App initialPath="/race?seed=5&size=6&algos=insertion-sort" />);
    const total = () => screen.getByTestId('lane-step').textContent?.split('/')[1]?.trim();
    const before = total();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId('lane-step')).toHaveTextContent(/^1 \//);
    fireEvent.keyDown(window, { key: 'End' });
    expect(screen.getByTestId('lane-place')).toHaveTextContent('1st');
    fireEvent.keyDown(window, { key: 'Home' });
    expect(screen.queryByTestId('lane-place')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider', { name: 'Size' }), { target: { value: '20' } });
    expect(screen.getByRole('slider', { name: 'Size' })).toHaveValue('20');
    expect(total()).not.toBe(before);
    fireEvent.change(screen.getByRole('combobox', { name: 'Speed' }), { target: { value: '4' } });
    expect(screen.getByRole('combobox', { name: 'Speed' })).toHaveValue('4');
  });

  it('spells out ordinals', () => {
    expect([1, 2, 3, 4, 5, 6].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th']);
  });
});
