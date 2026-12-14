import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

const CSS = readFileSync('src/index.css', 'utf8');
const ALGORITHM_PAGE = readFileSync('src/pages/AlgorithmPage.tsx', 'utf8');

describe('site footer', () => {
  it('names the author on every page, at the foot of the shell', async () => {
    for (const path of ['/', '/gallery', '/curriculum', '/graph-editor', '/sorting']) {
      const { unmount } = render(<App initialPath={path} />);
      const footer = await screen.findByTestId('site-footer');
      expect(footer.tagName).toBe('FOOTER');
      expect(footer).toHaveTextContent(`© ${String(new Date().getFullYear())} Abinesh Solairaj`);
      unmount();
    }
  });

  it('carries the current year rather than a year someone has to remember to edit', () => {
    render(<App initialPath="/" />);
    const text = screen.getByTestId('site-footer').textContent ?? '';
    const year = /©\s*(\d{4})/.exec(text)?.[1];
    expect(year).toBe(String(new Date().getFullYear()));
  });

  /*
   * The band and the algorithm page's pinned transport are the two things that want the bottom
   * of a phone screen. They agree through `--footer-h`, so this holds them to it: the token is
   * declared once, the band is exactly that tall, and the transport is lifted by exactly that
   * much below `lg` and let go of it above, where it is back in the flow.
   */
  it('reserves its height through one token the pinned transport reads too', () => {
    expect(CSS).toMatch(/--footer-h:\s*\d+px;/);
    const footer = readFileSync('src/components/SiteFooter.tsx', 'utf8');
    expect(footer).toContain('h-[var(--footer-h)]');
    expect(ALGORITHM_PAGE).toContain('bottom-[var(--footer-h)]');
    expect(ALGORITHM_PAGE).toContain('lg:bottom-auto');
    expect(ALGORITHM_PAGE).not.toContain('fixed inset-x-0 bottom-0');
  });
});
