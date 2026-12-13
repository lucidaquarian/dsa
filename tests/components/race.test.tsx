import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { standingsOrder } from '@/components/RaceStandings';
import { ordinal, type LaneState } from '@/engine/race';

/**
 * The race page, rendered and arrived at.
 *
 * It is behind `lazy` now — it is the one page that wants a whole category of implementations, and
 * keeping it out of the entry is worth 64,835 bytes — so the first paint is a Suspense fallback and
 * a synchronous query finds nothing. Everything after this await is the page itself.
 */
const raceAt = async (path: string) => {
  render(<App initialPath={path} />);
  return await screen.findByRole('heading', { name: 'Sorting race' });
};

const laneNames = () =>
  screen.getAllByTestId('race-lane').map((el) => within(el).getByRole('heading').textContent);

describe('race page', () => {
  it('renders one lane per selected algorithm with its stats at the start', async () => {
    await raceAt('/race?seed=5&size=8&algos=bubble-sort,quick-sort');
    expect(screen.getByRole('heading', { name: 'Sorting race' })).toBeInTheDocument();
    expect(laneNames()).toEqual(['Bubble sort', 'Quick sort (Lomuto)']);
    // exactly the two named in the URL are pressed, whichever other sorts are on offer
    const chips = within(screen.getByRole('group', { name: 'Algorithms' })).getAllByRole('button');
    const pressed = chips
      .filter((c) => c.getAttribute('aria-pressed') === 'true')
      .map((c) => c.textContent);
    expect(pressed).toEqual(['Bubble sort', 'Quick sort (Lomuto)']);
    expect(chips.length).toBeGreaterThan(pressed.length);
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

  it('adds and removes lanes with the chips and never removes the last one', async () => {
    await raceAt('/race?seed=5&algos=bubble-sort');
    expect(laneNames()).toEqual(['Bubble sort']);
    const group = screen.getByRole('group', { name: 'Algorithms' });
    const only = within(group).getByRole('button', { name: 'Bubble sort' });
    // The last chip stays focusable and fully drawn; it just refuses to be removed.
    expect(only).toHaveAttribute('aria-disabled', 'true');
    expect(only).toBeEnabled();
    fireEvent.click(only);
    expect(laneNames()).toEqual(['Bubble sort']);
    fireEvent.click(within(group).getByRole('button', { name: 'Merge sort' }));
    expect(laneNames()).toEqual(['Bubble sort', 'Merge sort']);
    expect(only).not.toHaveAttribute('aria-disabled');
    fireEvent.click(only);
    expect(laneNames()).toEqual(['Merge sort']);
  });

  it('steps, finishes with places for every lane, and restarts', async () => {
    await raceAt('/race?seed=5&size=6');
    const lanes = laneNames().length;
    expect(lanes).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    const steps = screen.getAllByTestId('lane-step').map((el) => el.textContent);
    expect(steps.some((s) => s?.startsWith('1 /'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    // every lane gets an ordinal, and no two share one — the count follows the registry
    const placesShown = screen.getAllByTestId('lane-place').map((el) => el.textContent);
    expect(placesShown).toHaveLength(lanes);
    expect(new Set(placesShown).size).toBe(lanes);
    expect(placesShown).toContain('1st');
    // The standings list the lanes in finishing order, and each lane's badge agrees with it.
    const order = within(screen.getByTestId('race-standings'))
      .getAllByRole('link')
      .map((a) => a.textContent);
    for (const lane of screen.getAllByTestId('race-lane')) {
      const name = within(lane).getByRole('heading').textContent;
      const badge = within(lane).getByTestId('lane-place').textContent;
      expect(badge).toBe(ordinal(order.indexOf(name) + 1));
    }
    const strip = screen.getByTestId('race-standings').textContent ?? '';
    const times = [...strip.matchAll(/(\d+\.\d)s/g)].map((m) => Number(m[1]));
    expect(times).toHaveLength(lanes);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(screen.getByRole('status')).toHaveTextContent(/^Race over\. 1st /);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    expect(screen.queryByTestId('lane-place')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled();
  });

  it('answers the keyboard and the size slider', async () => {
    await raceAt('/race?seed=5&size=6&algos=insertion-sort');
    const total = () => screen.getByTestId('lane-step').textContent?.split('/')[1]?.trim();
    const before = total();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId('lane-step')).toHaveTextContent(/^2 \//);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('lane-step')).toHaveTextContent(/^1 \//);
    // Keys typed into a field, or with a modifier, are not shortcuts.
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Size' }), { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight', ctrlKey: true });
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

  it('plays and pauses on Space, but leaves Space to a focused button', async () => {
    await raceAt('/race?seed=5&size=6&algos=bubble-sort');
    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    const chip = within(screen.getByRole('group', { name: 'Algorithms' })).getByRole('button', {
      name: 'Merge sort',
    });
    chip.focus();
    fireEvent.keyDown(chip, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('scrubs by race time and links each result to the lane page with the raced input', async () => {
    await raceAt('/race?seed=5&size=6&algos=bubble-sort');
    fireEvent.change(screen.getByRole('slider', { name: 'Race time' }), {
      target: { value: '1200' },
    });
    expect(screen.getByTestId('lane-step')).not.toHaveTextContent(/^0 \//);
    expect(screen.getByRole('slider', { name: 'Race time' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^1\.2s of \d+\.\ds$/),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const link = within(screen.getByTestId('race-standings')).getByRole('link', {
      name: 'Bubble sort',
    });
    // Six values are not what the lane page would generate from the seed, so they travel along.
    expect(link).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/sorting\/bubble-sort\?seed=5&input=/),
    );
    // R picks a new seed, which restarts the race: the standings stay, with nobody home.
    fireEvent.keyDown(window, { key: 'R' });
    expect(screen.getByTestId('standing')).not.toHaveAttribute('data-place');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const next = within(screen.getByTestId('race-standings')).getByRole('link', {
      name: 'Bubble sort',
    });
    expect(next.getAttribute('href')).not.toMatch(/seed=5&/);
  });

  it('picks a seed when the URL has none and links the default size without an input', async () => {
    await raceAt('/race?algos=quick-sort');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const link = within(screen.getByTestId('race-standings')).getByRole('link');
    expect(link).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/sorting\/quick-sort\?seed=\d+$/),
    );
  });

  it('spells out ordinals', () => {
    expect([1, 2, 3, 4, 5, 6].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th']);
  });
});

/**
 * The results card this replaces sat below thirteen lane cards and appeared only once the last
 * lane was home, so during the race — the only time the question is live — who was winning was a
 * matter of reading a percentage off each of thirteen headers and sorting them yourself.
 */
describe('the standings', () => {
  const lane = (
    id: string,
    cursor: number,
    total: number,
    place: number | null = null,
    finishTime = 0,
  ): LaneState => ({
    id,
    name: id,
    cursor,
    total,
    stats: { compares: 0, swaps: 0, writes: 0 },
    finishTime,
    place,
  });

  it('puts the lanes that are home first, in the order they got there', () => {
    const order = standingsOrder([
      lane('slow', 10, 100),
      lane('second', 50, 50, 2, 900),
      lane('first', 30, 30, 1, 400),
    ]);
    expect(order.map((l) => l.id)).toEqual(['first', 'second', 'slow']);
  });

  it('orders the rest by how far they have got, not by how many steps they have taken', () => {
    // `ahead` has taken fewer steps and is further along: a lane with a shorter trace is closer
    // to the end at the same cursor, which is the whole reason one of them will win.
    const order = standingsOrder([lane('behind', 40, 400), lane('ahead', 30, 60)]);
    expect(order.map((l) => l.id)).toEqual(['ahead', 'behind']);
  });

  it('leaves lanes level with each other in the order they race in', () => {
    // Otherwise two lanes neck and neck swap places on every frame of the playback.
    const order = standingsOrder([lane('a', 10, 100), lane('b', 10, 100), lane('c', 10, 100)]);
    expect(order.map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });

  it('ranks the field while it is still running, with nobody home', async () => {
    await raceAt('/race?seed=5&size=10');
    fireEvent.change(screen.getByRole('slider', { name: 'Race time' }), {
      target: { value: '1500' },
    });
    const rows = screen.getAllByTestId('standing').map((el) => el.textContent ?? '');
    expect(rows.length).toBeGreaterThan(1);
    const percents = rows.map((row) => Number(/(\d+)%/.exec(row)?.[1] ?? NaN));
    expect(percents.some(Number.isNaN)).toBe(false);
    expect(percents).toEqual([...percents].sort((a, b) => b - a));
    expect(screen.getByTestId('standings-count')).toHaveTextContent(
      `0 of ${String(rows.length)} home`,
    );
  });

  it('promotes the winner to the top of the list once the race is over', async () => {
    await raceAt('/race?seed=5&size=6&algos=bubble-sort,merge-sort');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const rows = screen.getAllByTestId('standing');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('data-place', '1');
    expect(screen.getByTestId('standings-count')).toHaveTextContent('all home');
  });
});
