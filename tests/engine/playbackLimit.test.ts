import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { PlaybackController } from '@/engine/playback';
import { createFakeClock } from './fakeClock';

const trace = () => {
  const meta = registry.byId('bubble-sort');
  if (!meta) throw new Error('bubble sort');
  return meta.run(meta.generateInput(2));
};

describe('playback gate', () => {
  it('holds forward motion at the limit for play, step, and seek, and never blocks stepping back', () => {
    const clock = createFakeClock();
    const c = new PlaybackController(clock);
    c.load(trace());
    c.setLimit(3);
    c.play();
    clock.advance(60_000);
    expect(c.getState().cursor).toBe(3);
    expect(c.getState().playing).toBe(false);
    c.stepForward();
    expect(c.getState().cursor).toBe(3);
    c.seek(10);
    expect(c.getState().cursor).toBe(3);
    c.stepBack();
    expect(c.getState().cursor).toBe(2);
    c.finish();
    expect(c.getState().cursor).toBe(3);
    c.setLimit(null);
    c.finish();
    expect(c.getState().cursor).toBe(c.getState().total);
  });

  it('pauses playback when a limit is set below the cursor and clears on load', () => {
    const clock = createFakeClock();
    const c = new PlaybackController(clock);
    c.load(trace());
    c.seek(5);
    c.play();
    c.setLimit(4);
    expect(c.getState().playing).toBe(false);
    expect(c.getState().cursor).toBe(5);
    c.stepBack();
    expect(c.getState().cursor).toBe(4);
    c.load(trace());
    expect(c.getLimit()).toBeNull();
  });
});
