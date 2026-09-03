import { describe, expect, it, vi } from 'vitest';
import { BASE_DELAY_MS, PlaybackController, eventWeight } from '@/engine/playback';
import { ArrayTracer } from '@/engine/tracer';
import type { Trace } from '@/engine/trace';
import { createFakeClock } from './fakeClock';

function sampleTrace(): Trace<'array'> {
  const t = ArrayTracer.fromValues([3, 2, 1]);
  t.compare(0, 1); // weight 1 → 600 ms
  t.swap(0, 1); // weight 1.5 → 900 ms
  t.pointer('i', 1); // weight 0.4 → 240 ms
  t.markSorted([2]); // weight 1 → 600 ms
  return t.finish();
}

function setup() {
  const clock = createFakeClock();
  const pc = new PlaybackController<'array'>(clock);
  pc.load(sampleTrace());
  return { clock, pc };
}

describe('PlaybackController', () => {
  it('starts at the initial state after load', () => {
    const { pc } = setup();
    expect(pc.getState()).toEqual({ cursor: 0, total: 4, playing: false, speed: 1 });
    expect(pc.currentEvent()).toBeNull();
    expect(pc.currentSnapshot()?.elements.map((e) => e.value)).toEqual([3, 2, 1]);
  });

  it('steps forward and back within bounds', () => {
    const { pc } = setup();
    pc.stepBack();
    expect(pc.getState().cursor).toBe(0);
    pc.stepForward();
    pc.stepForward();
    expect(pc.getState().cursor).toBe(2);
    expect(pc.currentEvent()?.type).toBe('swap');
    expect(pc.currentSnapshot()?.elements.map((e) => e.value)).toEqual([2, 3, 1]);
    pc.finish();
    expect(pc.getState().cursor).toBe(4);
    pc.stepForward();
    expect(pc.getState().cursor).toBe(4);
  });

  it('seek clamps and rounds', () => {
    const { pc } = setup();
    pc.seek(99);
    expect(pc.getState().cursor).toBe(4);
    pc.seek(-3);
    expect(pc.getState().cursor).toBe(0);
    pc.seek(2.6);
    expect(pc.getState().cursor).toBe(3);
  });

  it('advances on the clock using per-event weights', () => {
    const { clock, pc } = setup();
    pc.play();
    expect(pc.getState().playing).toBe(true);
    clock.advance(BASE_DELAY_MS - 16);
    expect(pc.getState().cursor).toBe(0);
    clock.advance(32);
    expect(pc.getState().cursor).toBe(1);
    clock.advance(900);
    expect(pc.getState().cursor).toBe(2);
    clock.advance(240);
    expect(pc.getState().cursor).toBe(3);
    clock.advance(600);
    expect(pc.getState().cursor).toBe(4);
    expect(pc.getState().playing).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  it('pause is exact: no frames run while paused and progress is kept', () => {
    const { clock, pc } = setup();
    pc.play();
    clock.advance(300);
    pc.pause();
    expect(clock.pending()).toBe(0);
    clock.advance(5000);
    expect(pc.getState().cursor).toBe(0);
    pc.play();
    clock.advance(BASE_DELAY_MS + 16);
    expect(pc.getState().cursor).toBe(1);
  });

  it('speed change mid-step keeps the elapsed fraction', () => {
    const { clock, pc } = setup();
    pc.play();
    clock.advance(304); // about half of the 600 ms step
    pc.setSpeed(2); // remaining half now takes 150 ms instead of 300
    expect(pc.getState().speed).toBe(2);
    clock.advance(128);
    expect(pc.getState().cursor).toBe(0);
    clock.advance(48);
    expect(pc.getState().cursor).toBe(1);
  });

  it('clamps speed to the allowed range', () => {
    const { pc } = setup();
    pc.setSpeed(100);
    expect(pc.getState().speed).toBe(8);
    pc.setSpeed(0);
    expect(pc.getState().speed).toBe(0.25);
  });

  it('play at the end is a no-op and restart returns to the initial state', () => {
    const { clock, pc } = setup();
    pc.finish();
    pc.play();
    expect(pc.getState().playing).toBe(false);
    expect(clock.pending()).toBe(0);
    pc.restart();
    expect(pc.getState().cursor).toBe(0);
  });

  it('notifies subscribers with a stable state object and supports unsubscribe', () => {
    const { pc } = setup();
    const listener = vi.fn();
    const unsubscribe = pc.subscribe(listener);
    const before = pc.getState();
    pc.stepForward();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(pc.getState()).not.toBe(before);
    expect(pc.getState()).toBe(pc.getState());
    unsubscribe();
    pc.stepForward();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stepping back to the start and forward again yields identical snapshots', () => {
    const { pc } = setup();
    pc.finish();
    const forward: unknown[] = [];
    while (pc.getState().cursor > 0) {
      forward.unshift(pc.currentSnapshot());
      pc.stepBack();
    }
    const again: unknown[] = [];
    while (pc.getState().cursor < pc.getState().total) {
      pc.stepForward();
      again.push(pc.currentSnapshot());
    }
    expect(again).toEqual(forward);
    again.forEach((s, i) => {
      expect(s).toBe(forward[i]);
    });
  });

  it('currentMessage persists the latest narration across silent events', () => {
    const t = ArrayTracer.fromValues([2, 1]);
    t.say('first').compare(0, 1);
    t.pointer('j', 0);
    t.say('second').swap(0, 1);
    const pc = new PlaybackController(createFakeClock());
    pc.load(t.finish());
    expect(pc.currentMessage()).toBeNull();
    pc.stepForward();
    expect(pc.currentMessage()).toBe('first');
    pc.stepForward();
    expect(pc.currentMessage()).toBe('first');
    pc.stepForward();
    expect(pc.currentMessage()).toBe('second');
  });

  it('eventWeight falls back to defaults and honours overrides', () => {
    expect(eventWeight({ type: 'swap' })).toBe(1.5);
    expect(eventWeight({ type: 'unknown-type' })).toBe(1);
    expect(eventWeight({ type: 'swap', duration: 0.1 })).toBe(0.1);
  });
});
