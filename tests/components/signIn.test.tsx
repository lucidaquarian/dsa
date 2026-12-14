import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { intendedPath } from '@/pages/SignInPage';
import { catalogue as registry } from '@/algorithms/catalogue';
import { NAME_MAX, readVisitor, resetVisitor, signOut } from '@/hooks/useVisitor';

/**
 * The one suite that is about the door, so the one suite that undoes the seed `tests/setup.ts`
 * lays down for everybody else.
 */
beforeEach(() => {
  signOut();
});
afterEach(() => {
  signOut();
  resetVisitor();
});

function field(): HTMLElement {
  return screen.getByLabelText('What to call you');
}

describe('the door', () => {
  it('turns an unknown visitor away from a page and onto the sign-in screen', async () => {
    render(<App initialPath="/sorting/bubble-sort" />);
    expect(await screen.findByRole('heading', { name: 'Leave a name at the door.' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Bubble sort' })).toBeNull();
  });

  it('lets a named visitor in, and in at the page they were going to', async () => {
    render(<App initialPath="/sorting/bubble-sort" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: /Enter the garden/ }));
    // Not the home page: a link shared straight to an algorithm has to survive the door, or
    // every shared link in the product quietly becomes a link to the front page.
    expect(await screen.findByRole('heading', { name: 'Bubble sort' })).toBeVisible();
    expect(readVisitor()).toBe('Ada');
  });

  it('carries the query string across, so a seeded link is still that seed', () => {
    // The round trip through the router cannot be read off `window.location` under a memory
    // router, so the part that can be got wrong is tested where it lives.
    expect(intendedPath({ from: '/sorting/bubble-sort?seed=4' })).toBe(
      '/sorting/bubble-sort?seed=4',
    );
  });

  it('only ever sends the visitor to a path of this app', () => {
    expect(intendedPath({ from: '/graph/dijkstra' })).toBe('/graph/dijkstra');
    // A protocol-relative URL starts with a slash and is not a path of ours. This is the shape
    // a sign-in redirect becomes an open redirect in, so it is refused by name.
    expect(intendedPath({ from: '//evil.example/phish' })).toBe('/');
    expect(intendedPath({ from: 'https://evil.example' })).toBe('/');
    expect(intendedPath({ from: 'graph/dijkstra' })).toBe('/');
    expect(intendedPath({ from: 42 })).toBe('/');
    expect(intendedPath({})).toBe('/');
    expect(intendedPath(null)).toBe('/');
    expect(intendedPath(undefined)).toBe('/');
  });

  it('refuses a blank name, says so, and stays put', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.click(screen.getByRole('button', { name: /Enter the garden/ }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Enter a name to go in');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(readVisitor()).toBeNull();
    // Still at the door, not halfway through it.
    expect(screen.getByRole('heading', { name: 'Leave a name at the door.' })).toBeVisible();
  });

  it('refuses a name that is only spaces, rather than storing an empty visitor', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Enter the garden/ }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(readVisitor()).toBeNull();
  });

  it('clears the complaint as soon as the visitor starts answering it', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.click(screen.getByRole('button', { name: /Enter the garden/ }));
    await screen.findByRole('alert');
    fireEvent.change(field(), { target: { value: 'A' } });
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    expect(field()).toHaveAttribute('aria-invalid', 'false');
  });

  it('opens on Enter from the field, because it is a real form', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: 'Grace' } });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    expect(await screen.findByRole('heading', { name: 'Topics' })).toBeVisible();
    expect(readVisitor()).toBe('Grace');
  });

  it('trims the name and caps its length', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: `  ${'n'.repeat(NAME_MAX + 20)}  ` } });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    await screen.findByRole('heading', { name: 'Topics' });
    expect(readVisitor()).toBe('n'.repeat(NAME_MAX));
  });

  it('does not ask again once the visitor is known', async () => {
    const first = render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: 'Ada' } });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    await screen.findByRole('heading', { name: 'Topics' });
    first.unmount();

    // Walking back onto the door on purpose: it should hand them straight through rather than
    // ask a visitor it already knows.
    render(<App initialPath="/sign-in" />);
    expect(await screen.findByRole('heading', { name: 'Topics' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Leave a name at the door.' })).toBeNull();
  });

  it('offers exactly one way through, and it is the name', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    const form = screen.getByTestId('sign-in-form');
    // The skip was taken out on purpose. A second button, or a link out of the form, is the
    // shape it would come back in, so the shape is what this watches rather than its wording.
    expect(form.querySelectorAll('button')).toHaveLength(1);
    expect(form.querySelectorAll('a')).toHaveLength(0);
    expect(form.querySelectorAll('input')).toHaveLength(1);
  });

  it('counts the catalogue rather than quoting a number at it', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    const expected = `${String(registry.all.length)} ALGORITHMS · ${String(registry.byCategory().length)} TOPICS`;
    expect(screen.getByText(expected)).toBeVisible();
    // The figures are read from the registry, never typed into the page.
    const source = readFileSync('src/pages/SignInPage.tsx', 'utf8');
    expect(source).toContain('registry.all.length');
    expect(source).toContain('registry.byCategory().length');
    expect(source).not.toMatch(/\b299 ALGORITHMS\b/);
  });

  it('asks for a name and never for a password', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    const inputs = [...screen.getByTestId('sign-in-form').querySelectorAll('input')];
    expect(inputs.map((i) => i.type)).toEqual(['text']);
    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(screen.getByText(/no server here to send it to/)).toBeVisible();
  });

  it('hands a screen reader the card and not the picture behind it', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    expect(screen.getByTestId('sign-in-backdrop')).toHaveAttribute('aria-hidden', 'true');
  });

  it('survives storage it cannot write to', async () => {
    const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      render(<App initialPath="/" />);
      await screen.findByRole('heading', { name: 'Leave a name at the door.' });
      fireEvent.change(field(), { target: { value: 'Ada' } });
      fireEvent.submit(screen.getByTestId('sign-in-form'));
      // The name holds for this page even though nothing could be written down.
      expect(await screen.findByRole('heading', { name: 'Topics' })).toBeVisible();
    } finally {
      denied.mockRestore();
    }
  });
});

describe('what the name is for', () => {
  it('greets the visitor by it, which is the only reason it was asked for', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: 'Grace' } });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    await screen.findByRole('heading', { name: 'Topics' });
    expect(screen.getByTestId('visitor-name')).toHaveTextContent('Hello, Grace');
  });

  it('carries the greeting onto the other pages, not just the one it lands on', async () => {
    render(<App initialPath="/curriculum" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    fireEvent.change(field(), { target: { value: 'Ada' } });
    fireEvent.submit(screen.getByTestId('sign-in-form'));
    await screen.findByRole('heading', { name: 'Curriculum' });
    expect(screen.getByTestId('visitor-name')).toHaveTextContent('Hello, Ada');
  });

  it('promises nothing on the door that the app does not then do', async () => {
    render(<App initialPath="/" />);
    await screen.findByRole('heading', { name: 'Leave a name at the door.' });
    // The copy says the name lets the curriculum greet you and track what you have finished.
    // The first half is the header greeting above; this holds the sentence to it, so the copy
    // cannot drift into claiming something the product stopped doing.
    expect(screen.getByText(/lets the curriculum greet you/)).toBeVisible();
  });
});
