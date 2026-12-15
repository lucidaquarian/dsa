import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { ARRIVAL_ENDPOINT } from '@/lib/announceArrival';
import { resetVisitor, signOut } from '@/hooks/useVisitor';

beforeEach(() => {
  signOut();
});
afterEach(() => {
  signOut();
  resetVisitor();
  vi.unstubAllGlobals();
});

async function atTheDoor(): Promise<void> {
  render(<App initialPath="/" />);
  await screen.findByRole('heading', { name: 'Leave a name at the door.' });
}

function enter(name: string, email = 'ada@example.com'): void {
  fireEvent.change(screen.getByLabelText('What to call you'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Your email address'), { target: { value: email } });
  fireEvent.submit(screen.getByTestId('sign-in-form'));
}

describe('telling the server somebody arrived', () => {
  it('posts both fields once, to the one endpoint, as JSON', async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response(null, { status: 204 }));
    });

    await atTheDoor();
    enter('Grace', 'grace@example.com');
    await screen.findByRole('heading', { name: 'Topics' });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(ARRIVAL_ENDPOINT);
    // Against the Worker, not just against the constant. Comparing the posted URL to the very
    // constant the code posts to holds for any value of it — rename the constant and every
    // test still passes while in production each arrival falls through to the SPA handler,
    // returns index.html, and is never recorded.
    // Matched loosely on purpose. Pinning the exact source line made the test fail on any
    // behaviour-preserving rewrite of the route check, and pinning the array to exactly one
    // element made it fail the day a second legitimate route was added. What has to hold is
    // that the Worker names this path and that the path is one the Worker is invoked for.
    const worker = readFileSync('worker/index.ts', 'utf8');
    expect(worker).toContain(ARRIVAL_ENDPOINT);
    const wrangler = readFileSync('wrangler.jsonc', 'utf8');
    const first = /"run_worker_first"\s*:\s*\[([^\]]*)\]/.exec(wrangler)?.[1] ?? '';
    const patterns = [...first.matchAll(/"([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(patterns.length).toBeGreaterThan(0);
    // The endpoint must be covered by one of them, or the SPA fallback answers it with
    // index.html and no arrival is ever recorded.
    const covered = patterns.some((p) =>
      p.endsWith('/*') ? ARRIVAL_ENDPOINT.startsWith(p.slice(0, -1)) : p === ARRIVAL_ENDPOINT,
    );
    expect(covered).toBe(true);
    expect(calls[0]?.init?.method).toBe('POST');
    const body = calls[0]?.init?.body;
    expect(typeof body).toBe('string');
    expect(JSON.parse(typeof body === 'string' ? body : '{}')).toEqual({
      name: 'Grace',
      email: 'grace@example.com',
    });
    // Signing in navigates immediately, and a browser may cancel an in-flight request when it
    // does. Without `keepalive` the announcement is lost exactly when it is made.
    expect(calls[0]?.init?.keepalive).toBe(true);
  });

  it('sends both fields cleaned the same way the server would clean them', async () => {
    const bodies: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      bodies.push(typeof init?.body === 'string' ? init.body : '');
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    await atTheDoor();
    enter('   Ada   ', '  Ada@Example.COM  ');
    await screen.findByRole('heading', { name: 'Topics' });
    // Trimmed, and the address lowercased — exactly what `sanitizeEmail` does on the server, so
    // the row that is stored is the row the page showed the visitor.
    expect(JSON.parse(bodies[0] ?? '{}')).toEqual({ name: 'Ada', email: 'ada@example.com' });
  });

  it('sends nothing at all when either field was refused', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchSpy);

    await atTheDoor();
    enter('   ', 'ada@example.com');
    await screen.findByRole('alert');
    expect(fetchSpy).not.toHaveBeenCalled();

    // A name but no usable address: still nothing goes out, and the complaint is on the field
    // that caused it rather than on the one that did not.
    enter('Ada', 'not-an-address');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter an email address');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /*
   * The three that matter most. The announcement is the least important thing on this screen
   * and the most likely to fail — an ad blocker, an offline laptop, a Worker that is down —
   * and in every one of those cases the visitor must still get in.
   */
  it('lets the visitor in when the call rejects', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    await atTheDoor();
    enter('Ada');
    expect(await screen.findByRole('heading', { name: 'Topics' })).toBeVisible();
  });

  it('lets the visitor in when the call throws before it is even made', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('blocked by extension');
    });
    await atTheDoor();
    enter('Ada');
    expect(await screen.findByRole('heading', { name: 'Topics' })).toBeVisible();
  });

  it('lets the visitor in when the browser has no fetch at all', async () => {
    vi.stubGlobal('fetch', undefined);
    await atTheDoor();
    enter('Ada');
    expect(await screen.findByRole('heading', { name: 'Topics' })).toBeVisible();
  });

  it('never waits for the call: a request that never settles does not hold the door', async () => {
    vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
    await atTheDoor();
    enter('Ada');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Topics' })).toBeVisible();
    });
  });

  it('says on the door that both fields are sent, because they are', async () => {
    await atTheDoor();
    // The behaviour and the copy change together or not at all. The page posts a name and an
    // address, so the page has to say what the address is for — an address is the half a
    // visitor would least expect to travel. It is said once, in the lede, rather than twice.
    expect(screen.getByText(/the address is so Abinesh knows who is using it/)).toBeVisible();
    const page = readFileSync('src/pages/SignInPage.tsx', 'utf8');
    expect(page).toContain('announceArrival(cleanName, cleanEmail)');
    // Two sentences this screen used to carry claimed the opposite. Neither may come back
    // while the call does.
    expect(page).not.toContain('there is no server here to send it to');
    expect(page).not.toContain('no tracking');
    // And the note that was removed must not leave a dangling pointer behind it: a field
    // describing itself by an id that is not on the page loses its description silently.
    expect(page).not.toContain('visitor-note');
  });
});
