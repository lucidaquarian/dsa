import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { BASE_DELAY_MS, type PlaybackClock, PlaybackController } from '@/engine/playback';

/**
 * A clock the test drives by hand. A backgrounded tab is exactly this: `requestAnimationFrame`
 * stops firing, so the next frame arrives with `now()` far beyond where playback left off.
 */
function fakeClock(): { clock: PlaybackClock; advance: (ms: number) => void } {
  let t = 0;
  let pending: ((time: number) => void) | null = null;
  return {
    clock: {
      now: () => t,
      schedule: (f) => {
        pending = f;
        return 1;
      },
      cancel: () => {
        pending = null;
      },
    },
    advance(ms: number) {
      t += ms;
      const f = pending;
      pending = null;
      f?.(t);
    },
  };
}

function loaded(): { controller: PlaybackController; advance: (ms: number) => void } {
  const algorithm = registry.byId('bubble-sort');
  if (!algorithm) throw new Error('bubble-sort is missing from the registry');
  const { clock, advance } = fakeClock();
  const controller = new PlaybackController(clock);
  controller.load(algorithm.run(algorithm.generateInput(3)));
  return { controller, advance };
}

describe('playback after the clock jumps', () => {
  it('does not consume the trace when a frame arrives seconds late', () => {
    const { controller, advance } = loaded();
    controller.play();
    advance(BASE_DELAY_MS);
    const before = controller.getState().cursor;
    expect(before).toBeGreaterThan(0);

    // Half a minute in a hidden tab, then one frame. Unclamped this ran the cursor from 1 to 56.
    advance(30_000);
    const after = controller.getState().cursor;
    expect(after - before).toBeLessThanOrEqual(4);
    // It carries on playing rather than stalling or ending.
    expect(controller.getState().playing).toBe(true);
  });

  it('resynchronises rather than paying the backlog back over later frames', () => {
    const { controller, advance } = loaded();
    controller.play();
    advance(30_000);
    const afterStall = controller.getState().cursor;
    // A backlog carried in `stepStart` would show up here as a burst on the next ordinary frames.
    advance(BASE_DELAY_MS);
    advance(BASE_DELAY_MS);
    expect(controller.getState().cursor - afterStall).toBeLessThanOrEqual(4);
  });

  it('still advances one step per delay at ordinary frame rates', () => {
    // The clamp must not slow normal playback: sixteen frames of 60Hz across one step boundary.
    const { controller, advance } = loaded();
    controller.play();
    const start = controller.getState().cursor;
    for (let i = 0; i < 36; i++) advance(1000 / 60);
    // 36 frames is 600ms, exactly one step at the default weight-1 event.
    expect(controller.getState().cursor).toBeGreaterThan(start);
    expect(controller.getState().cursor - start).toBeLessThanOrEqual(2);
  });
});
