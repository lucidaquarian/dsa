import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { readVisitor, resetVisitor, signOut } from '@/hooks/useVisitor';
import {
  flushProgress,
  isWatched,
  readProgress,
  recordProgress,
  resetProgress,
} from '@/engine/progress';

beforeEach(() => {
  resetProgress();
});
afterEach(() => {
  signOut();
  resetVisitor();
  resetProgress();
});

async function inside(path = '/'): Promise<void> {
  render(<App initialPath={path} />);
  await screen.findByTestId('visitor-name');
}

describe('the way back out', () => {
  it('puts the visitor back at the door', async () => {
    await inside();
    fireEvent.click(screen.getByTestId('sign-out-header'));
    expect(await screen.findByRole('heading', { name: 'Leave a name at the door.' })).toBeVisible();
    expect(readVisitor()).toBeNull();
  });

  it('takes the greeting with it', async () => {
    await inside();
    fireEvent.click(screen.getByTestId('sign-out-header'));
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    expect(screen.queryByTestId('visitor-name')).toBeNull();
  });

  it('leaves from wherever you are, not only from the home page', async () => {
    await inside('/curriculum');
    fireEvent.click(screen.getByTestId('sign-out-header'));
    expect(await screen.findByRole('heading', { name: 'Leave a name at the door.' })).toBeVisible();
  });

  /*
   * The one that would be a real loss if it broke. Progress is kept per browser and always was —
   * it predates the door entirely — so signing out must forget the name and nothing else. A
   * reader who signs out after working through half the curriculum and comes back under another
   * name still has every page they finished.
   */
  it('forgets the name and not the reading', async () => {
    recordProgress('bubble-sort', 40, 40);
    flushProgress();
    expect(isWatched(readProgress(), 'bubble-sort')).toBe(true);

    await inside();
    fireEvent.click(screen.getByTestId('sign-out-header'));
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });

    expect(readVisitor()).toBeNull();
    // Against storage, not against `readProgress()`. That reads a module-level cache which
    // outlives the key being deleted, so asserting on it passes whether the row survived or
    // not — this test was written that way first and let a mutation that wiped progress on
    // sign-out go straight through.
    expect(localStorage.getItem('algogarden.progress')).toContain('bubble-sort');
    expect(isWatched(readProgress(), 'bubble-sort')).toBe(true);
  });

  it('lets the visitor straight back in under a different name', async () => {
    await inside();
    fireEvent.click(screen.getByTestId('sign-out-header'));
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(screen.getByLabelText('What to call you'), { target: { value: 'Grace' } });
    fireEvent.change(screen.getByLabelText('Your email address'), {
      target: { value: 'grace@example.com' },
    });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    expect(await screen.findByTestId('visitor-name')).toHaveTextContent('Hello, Grace');
  });

  /*
   * A phone header already carries the wordmark, Browse and the theme switch; a fourth control
   * there overflows at 390px. So the sheet carries the only way out that a phone has, and if it
   * ever stopped doing so the gate would be a door that locks behind you.
   */
  it('is in the sheet as well, which is where a phone has to find it', async () => {
    await inside();
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    const sheet = await screen.findByRole('dialog', { name: 'Browse' });
    expect(within(sheet).getByText(/Signed in as Ada/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByTestId('sign-out-sheet'));
    expect(await screen.findByRole('heading', { name: 'Leave a name at the door.' })).toBeVisible();
  });

  it('gives each of its two homes an id of its own', async () => {
    // The header's is hidden below `sm` by CSS rather than unmounted, so both are in the DOM
    // on a phone. Sharing one id would make `getByTestId` throw as soon as the sheet opened.
    await inside();
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    await screen.findByRole('dialog', { name: 'Browse' });
    expect(screen.getAllByTestId('sign-out-header')).toHaveLength(1);
    expect(screen.getAllByTestId('sign-out-sheet')).toHaveLength(1);
  });

  it('frees the page it locked when the sheet was open', async () => {
    await inside();
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    await screen.findByRole('dialog', { name: 'Browse' });
    expect(document.body.style.overflow).toBe('hidden');
    const sheet = screen.getByRole('dialog', { name: 'Browse' });
    fireEvent.click(within(sheet).getByTestId('sign-out-sheet'));
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    // The sheet holds the page still while it is open. Signing out from inside it unmounts the
    // whole shell rather than closing the sheet, so the only thing that can give the page back
    // is the effect's own cleanup — which is worth an assertion, because a body left at
    // `overflow: hidden` is a sign-in screen that cannot be scrolled on a short window.
    await waitFor(() => {
      expect(document.body.style.overflow).not.toBe('hidden');
    });
  });
});
