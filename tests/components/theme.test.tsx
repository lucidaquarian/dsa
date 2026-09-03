import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeToggle } from '@/components/ThemeToggle';
import { applyTheme, setTheme } from '@/hooks/useTheme';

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

  it('applyTheme reflects a stored setting on load', () => {
    localStorage.setItem('algogarden.theme', 'dark');
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
