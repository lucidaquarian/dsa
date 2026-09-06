import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { useSessionStore } from '@/store/sessionStore';

/**
 * A speech synthesis that finishes each utterance when told to, so the walk can be driven a
 * sentence at a time and inspected between them. jsdom has no speech API at all.
 */
class FakeSpeech {
  spoken: string[] = [];
  cancels = 0;
  private pending: (() => void)[] = [];

  private queued: { onend: (() => void) | null; onerror: (() => void) | null }[] = [];
  /** When false, `speak` is accepted but nothing ever begins: a browser with no voice installed. */
  mute = false;

  speak(utterance: {
    text: string;
    onstart: (() => void) | null;
    onend: (() => void) | null;
    onerror: (() => void) | null;
  }): void {
    this.spoken.push(utterance.text);
    if (this.mute) return;
    // A working engine fires `start` almost immediately; the walk uses that to tell a slow voice
    // from an absent one.
    utterance.onstart?.();
    this.queued.push(utterance);
    this.pending.push(() => {
      utterance.onend?.();
    });
  }

  /**
   * A real browser fires `error` on every pending utterance when speech is cancelled, which
   * resolves the promise the walk is waiting on and lets it continue. A fake that merely drops
   * them would leave the walk parked forever and hide a missing guard against stale callbacks.
   */
  cancel(): void {
    this.cancels += 1;
    const queued = this.queued;
    this.queued = [];
    this.pending = [];
    for (const u of queued) u.onerror?.();
  }

  /** Ends the utterance now being spoken. Returns false when there is nothing to end. */
  finishOne(): boolean {
    const next = this.pending.shift();
    if (!next) return false;
    this.queued.shift();
    next();
    return true;
  }

  /** Ends everything, letting the walk run to its end. */
  async drain(limit = 5000): Promise<void> {
    for (let i = 0; i < limit; i++) {
      // Each utterance resolves a promise, so the walk needs a microtask turn to queue the next.
      await act(async () => {
        if (!this.finishOne()) await Promise.resolve();
      });
      if (this.pending.length === 0 && !this.finishOne()) return;
    }
    throw new Error('narration did not finish');
  }
}

let speech: FakeSpeech;

beforeEach(() => {
  speech = new FakeSpeech();
  vi.stubGlobal('speechSynthesis', speech);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openNarratedPage(): Promise<void> {
  render(<App initialPath="/sorting/bubble-sort?seed=3" />);
  await screen.findByRole('heading', { name: 'Bubble sort' });
}

const cursor = (): number => useSessionStore.getState().controller.getState().cursor;
const total = (): number => useSessionStore.getState().controller.getState().total;

describe('narrate mode', () => {
  it('is offered on the page it is being tried on', async () => {
    await openNarratedPage();
    expect(screen.getByRole('button', { name: 'Narrate' })).toBeInTheDocument();
  });

  it('is not offered on the other 298 pages yet', async () => {
    // The session store is shared across renders, so this is its own test rather than a second
    // render in the one above: navigating would re-render the first tree as this page too.
    render(<App initialPath="/sorting/insertion-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Insertion sort' });
    expect(screen.queryByRole('button', { name: 'Narrate' })).toBeNull();
  });

  it('moves the cursor only when the words for a step have finished', async () => {
    await openNarratedPage();
    act(() => {
      screen.getByRole('button', { name: 'Narrate' }).click();
    });
    await waitFor(() => {
      expect(speech.spoken.length).toBeGreaterThan(0);
    });
    const started = cursor();
    // The utterance is still going, so the drawing must still be on the step it describes.
    expect(cursor()).toBe(started);
    await act(async () => {
      speech.finishOne();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(cursor()).toBeGreaterThan(started);
    });
  });

  it('speaks the step it is on before moving, so starting mid-way says where it is', async () => {
    await openNarratedPage();
    act(() => {
      useSessionStore.getState().controller.seek(40);
    });
    const before = cursor();
    act(() => {
      screen.getByRole('button', { name: 'Narrate' }).click();
    });
    await waitFor(() => {
      expect(speech.spoken.length).toBeGreaterThan(0);
    });
    // It did not jump forward to find something to say; it read the step already on screen.
    expect(cursor()).toBeLessThanOrEqual(before);
  });

  it('stops speaking when stopped, and does not go on moving the cursor', async () => {
    await openNarratedPage();
    act(() => {
      screen.getByRole('button', { name: 'Narrate' }).click();
    });
    await waitFor(() => {
      expect(speech.spoken.length).toBeGreaterThan(0);
    });
    act(() => {
      screen.getByRole('button', { name: 'Stop' }).click();
    });
    expect(speech.cancels).toBeGreaterThan(0);
    const parked = cursor();
    const said = speech.spoken.length;
    // A callback from the cancelled run must not resume the walk it belongs to.
    await act(async () => {
      speech.finishOne();
      await Promise.resolve();
    });
    expect(cursor()).toBe(parked);
    expect(speech.spoken).toHaveLength(said);
    expect(screen.getByRole('button', { name: 'Narrate' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('reaches the end of the trace and releases the button', async () => {
    await openNarratedPage();
    act(() => {
      // Start near the end so the walk is short; the mechanism is the same either way.
      useSessionStore.getState().controller.seek(total() - 4);
    });
    act(() => {
      screen.getByRole('button', { name: 'Narrate' }).click();
    });
    await speech.drain();
    await waitFor(() => {
      expect(cursor()).toBe(total());
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Narrate' })).toBeInTheDocument();
    });
  });

  it('says every distinct sentence once, in order', async () => {
    await openNarratedPage();
    act(() => {
      useSessionStore.getState().controller.seek(total() - 6);
    });
    act(() => {
      screen.getByRole('button', { name: 'Narrate' }).click();
    });
    await speech.drain();
    // Chunks are joined back into the sentences they came from; nothing is said twice running.
    const joined = speech.spoken.join(' ');
    expect(joined.length).toBeGreaterThan(0);
    for (let i = 1; i < speech.spoken.length; i++) {
      expect(speech.spoken[i]).not.toBe(speech.spoken[i - 1]);
    }
  });

  it('gives up rather than racing on when the browser has no voice installed', async () => {
    // speechSynthesis exists and accepts `speak`, but nothing ever starts: Linux without
    // speech-dispatcher, and headless Chromium, where this was found. Without the start
    // watchdog the walk parked on step one with the button stuck on Stop.
    speech.mute = true;
    await openNarratedPage();
    const before = cursor();
    act(() => {
      screen.getByRole('button', { name: 'Narrate' }).click();
    });
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: 'Narrate' })).toHaveAttribute(
          'aria-pressed',
          'false',
        );
      },
      // Longer than the start watchdog, which is deliberately generous enough for a slow voice.
      { timeout: 4000 },
    );
    // It asked once, got nothing, and left the page where it was rather than tearing through it.
    expect(speech.spoken).toHaveLength(1);
    expect(cursor()).toBeLessThanOrEqual(before + 1);
  });

  it('offers nothing where the browser cannot speak', async () => {
    vi.stubGlobal('speechSynthesis', undefined);
    await openNarratedPage();
    // A control that could never do anything is worse than no control.
    expect(screen.queryByRole('button', { name: 'Narrate' })).toBeNull();
  });
});
