import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { readVisitor, resetVisitor, signIn, signOut } from '@/hooks/useVisitor';
import { NAME_MAX } from '@/lib/visitorInput';

const KEY = 'algogarden.visitor';

beforeEach(() => {
  // Cleared directly, not through `signOut`. The suite's setup seeds this key for every other
  // file, and clearing it via the very function under test means a build where `signOut` has
  // stopped writing leaves the seed in place and the first assertion below passes on it.
  localStorage.removeItem(KEY);
  resetVisitor();
});
afterEach(() => {
  signOut();
  resetVisitor();
});

/**
 * Everything here reads `localStorage` directly, on purpose.
 *
 * The rest of the suite asks `readVisitor()` whether the visitor is remembered, and that returns
 * a module-level cache. Deleting both storage writes from `publish()` left all 2623 tests green
 * — the app would have forgotten every visitor on every reload and the gate would have said
 * nothing. This file is the half that was missing: it never trusts the cache.
 */
describe('the visitor is written down, not just remembered', () => {
  it('puts the name in storage when the door is answered', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(screen.getByLabelText('What to call you'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Your email address'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    await screen.findByRole('heading', { name: 'Topics' });

    expect(localStorage.getItem(KEY)).toBe('Ada');
  });

  it('takes it out of storage on the way back out', async () => {
    signIn('Ada');
    expect(localStorage.getItem(KEY)).toBe('Ada');
    render(<App initialPath="/" />);
    fireEvent.click(await screen.findByTestId('sign-out-header'));
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });

    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('survives a reload, which is the whole point of writing it down', async () => {
    signIn('Grace');
    const first = render(<App initialPath="/curriculum" />);
    await screen.findByTestId('visitor-name');
    first.unmount();

    // A reload is a fresh module graph reading storage again. `resetVisitor` drops the cache,
    // which is as close as this environment gets, and is exactly the step that fails if the
    // name was only ever held in memory.
    resetVisitor();
    expect(readVisitor()).toBe('Grace');

    render(<App initialPath="/curriculum" />);
    expect(await screen.findByTestId('visitor-name')).toHaveTextContent('Hello, Grace');
  });

  it('stores the trimmed name, not the raw one', () => {
    signIn('   Ada Lovelace   ');
    expect(localStorage.getItem(KEY)).toBe('Ada Lovelace');
  });

  it('stores a capped name, so the cap is not only a field attribute', () => {
    // The test above was called "trimmed and capped" and only ever exercised trimming, so
    // deleting `.slice(0, NAME_MAX)` from `signIn` passed every test in the repository. The
    // field's own `maxLength` is a convenience a POST does not have to respect.
    signIn('n'.repeat(NAME_MAX + 40));
    expect(localStorage.getItem(KEY)).toHaveLength(NAME_MAX);
  });

  it('refuses to store a nameless visitor', () => {
    expect(signIn('   ')).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe('the sheet keeps the keyboard', () => {
  /**
   * The sheet's sign-out row is hidden at `sm` and up with a class, not the `hidden` attribute,
   * so it stayed in the DOM as a `display: none` button — and as the last thing the trap's
   * selector matched, it became a tab stop that could not take focus. jsdom has no layout and
   * no `checkVisibility`, so the only way to exercise the fix here is to supply one.
   */
  it('skips a stop that is there but not rendered', async () => {
    signIn('Ada');
    render(<App initialPath="/" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Browse' }));
    const sheet = await screen.findByRole('dialog', { name: 'Browse' });
    const hidden = within(sheet).getByTestId('sign-out-sheet');

    const proto = Element.prototype as unknown as { checkVisibility?: () => boolean };
    proto.checkVisibility = function checkVisibility(this: Element) {
      return this !== hidden;
    };
    try {
      const close = within(sheet).getByRole('button', { name: 'Close' });
      close.focus();
      fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
      // Shift+Tab from the first stop wraps to the last one. With the invisible button counted
      // it wrapped onto something that cannot take focus and the document lost it entirely.
      expect(document.activeElement).not.toBe(document.body);
      expect(sheet.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).not.toBe(hidden);
    } finally {
      delete proto.checkVisibility;
    }
  });
});
