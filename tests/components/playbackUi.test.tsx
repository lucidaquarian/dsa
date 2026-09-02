import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlaybackControls } from '@/components/PlaybackControls';
import { Scrubber } from '@/components/Scrubber';
import { SpeedSlider } from '@/components/SpeedSlider';
import { useSessionStore } from '@/store/sessionStore';

describe('playback UI', () => {
  beforeEach(() => {
    useSessionStore.getState().select('bubble-sort', 1);
    useSessionStore.getState().controller.restart();
  });

  it('steps, scrubs, and changes speed through the controller', () => {
    render(
      <>
        <PlaybackControls />
        <Scrubber />
        <SpeedSlider />
      </>,
    );
    const controller = useSessionStore.getState().controller;
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(controller.getState().cursor).toBe(1);
    fireEvent.change(screen.getByRole('slider', { name: 'Step' }), { target: { value: '5' } });
    expect(controller.getState().cursor).toBe(5);
    fireEvent.change(screen.getByRole('combobox', { name: 'Speed' }), { target: { value: '4' } });
    expect(controller.getState().speed).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    expect(controller.getState().cursor).toBe(0);
    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled();
  });

  it('regenerate produces a new trace and resets the cursor', () => {
    const before = useSessionStore.getState().trace;
    useSessionStore.getState().controller.finish();
    useSessionStore.getState().regenerate();
    const after = useSessionStore.getState();
    expect(after.trace).not.toBe(before);
    expect(after.controller.getState().cursor).toBe(0);
  });
});
