import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { ThemeToggle } from '@/components/ThemeToggle';
import { applyTheme, initTheme, setTheme } from '@/hooks/useTheme';

afterEach(() => {
  setTheme('system');
});

describe('theme', () => {
  it('pins the root data-theme attribute and persists the choice', () => {
    render(<ThemeToggle />);
    const group = screen.getByRole('radiogroup', { name: 'Theme' });
    expect(group).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    fireEvent.click(screen.getByRole('radio', { name: 'Dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('algogarden.theme')).toBe('dark');
    expect(screen.getByRole('radio', { name: 'Dark theme' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    fireEvent.click(screen.getByRole('radio', { name: 'System theme' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('algogarden.theme')).toBeNull();
  });

  it('initTheme reflects a stored setting before React mounts', () => {
    localStorage.setItem('algogarden.theme', 'dark');
    delete document.documentElement.dataset.theme;
    initTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
    localStorage.setItem('algogarden.theme', 'bogus');
    initTheme();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

/**
 * The drawer used to sit in the page flow and push the content down, so it read as part of the
 * page rather than as something over it, and the hero stayed visible underneath. It is a sheet
 * now, which is a promise about three things as much as about looks: it covers, it closes the
 * ways a sheet closes, and it hands focus back where it came from.
 */
describe('the mobile browse sheet', () => {
  it('opens over the page and closes again on navigation', () => {
    render(<App initialPath="/" />);
    const browse = screen.getByRole('button', { name: 'Browse' });
    expect(browse).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(browse);
    const sheet = screen.getByRole('dialog', { name: 'Browse' });
    // It covers rather than pushes: a modal layer, and the page beneath cannot be scrolled.
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(browse).toHaveAttribute('aria-expanded', 'true');

    // Sections start closed, so reaching a page from the sheet means opening one first.
    fireEvent.click(within(sheet).getByRole('button', { name: /^Searching/ }));
    fireEvent.click(within(sheet).getByRole('link', { name: 'Binary search' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('closes on Escape and on the scrim, and gives focus back to the button', () => {
    render(<App initialPath="/" />);
    const browse = screen.getByRole('button', { name: 'Browse' });

    fireEvent.click(browse);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    // Focus does not get stranded on a button that no longer exists.
    expect(document.activeElement).toBe(browse);

    fireEvent.click(browse);
    fireEvent.click(screen.getByRole('button', { name: 'Close the menu' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(browse);
  });

  it('finds a page by name without opening any section', () => {
    render(<App initialPath="/" />);
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    const sheet = screen.getByRole('dialog', { name: 'Browse' });
    // A search box that did nothing would be worse than no search box: 299 pages sit behind
    // seventeen closed sections, and this is the way past them that needs no guessing.
    fireEvent.change(within(sheet).getByRole('searchbox', { name: /Search algorithms/i }), {
      target: { value: 'kadane' },
    });
    fireEvent.click(within(sheet).getByRole('link', { name: /Kadane/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says so rather than showing an empty list when nothing matches', () => {
    render(<App initialPath="/" />);
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    const sheet = screen.getByRole('dialog', { name: 'Browse' });
    fireEvent.change(within(sheet).getByRole('searchbox', { name: /Search algorithms/i }), {
      target: { value: 'zzzzz' },
    });
    expect(within(sheet).getByText(/Nothing matches/)).toBeInTheDocument();
  });
});
