import { fireEvent, render, screen } from '@testing-library/react';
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

describe('mobile navigation', () => {
  it('toggles the algorithm list with the Browse button and closes it on navigation', () => {
    render(<App initialPath="/" />);
    const button = screen.getByRole('button', { name: 'Browse' });
    const nav = document.getElementById('algorithm-nav');
    expect(nav?.className).toContain('hidden');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('aria-expanded', 'true');
    expect(nav?.className).not.toContain('hidden');
    // Sections start closed, so reaching a page from the drawer means opening one first.
    fireEvent.click(screen.getByRole('button', { name: /Searching/ }));
    fireEvent.click(screen.getByRole('link', { name: 'Binary search' }));
    expect(screen.getByRole('button', { name: 'Browse' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
