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
    fireEvent.click(screen.getByTestId('sheet-scrim'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(browse);
  });

  /**
   * `aria-modal` is a promise to a screen reader and nothing at all to the tab order. Shift+Tab
   * off the first control in the sheet walked onto the scrim — a full-screen button — and then
   * into the page underneath, where twenty-two controls sat behind the dim, focusable and
   * invisible. Measured in a browser; these hold the four edges of the fix.
   */
  describe('and it holds the keyboard while it is open', () => {
    // The same set the trap works from: what a browser tabs to, less anything a `[hidden]`
    // ancestor takes back out (the sidebar's closed sections).
    const FOCUSABLE =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const openSheet = (): { sheet: HTMLElement; stops: HTMLElement[] } => {
      render(<App initialPath="/" />);
      fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
      const sheet = screen.getByRole('dialog', { name: 'Browse' });
      const stops = [...sheet.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (node) => node.closest('[hidden]') === null,
      );
      expect(stops.length).toBeGreaterThan(2);
      return { sheet, stops };
    };

    it('opens with focus inside it', () => {
      const { sheet } = openSheet();
      expect(document.activeElement).toBe(sheet);
    });

    it('sends Shift+Tab from the front round to the back', () => {
      const { stops } = openSheet();
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) throw new Error('no focusable stops in the sheet');
      first.focus();
      fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
      expect(document.activeElement).toBe(last);
    });

    it('sends Tab from the back round to the front', () => {
      const { stops } = openSheet();
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) throw new Error('no focusable stops in the sheet');
      last.focus();
      fireEvent.keyDown(last, { key: 'Tab' });
      expect(document.activeElement).toBe(first);
    });

    it('pulls focus back in if it gets out anyway', () => {
      const { stops } = openSheet();
      const first = stops[0];
      if (!first) throw new Error('no focusable stops in the sheet');
      const outside = screen.getByRole('button', { name: 'Browse' });
      outside.focus();
      fireEvent.keyDown(outside, { key: 'Tab' });
      expect(document.activeElement).toBe(first);
    });

    it('keeps the scrim out of the tab order, since it is not a control', () => {
      openSheet();
      const scrim = screen.getByTestId('sheet-scrim');
      expect(scrim).toHaveAttribute('tabindex', '-1');
      expect(scrim).toHaveAttribute('aria-hidden', 'true');
    });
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
