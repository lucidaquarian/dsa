import { useEffect } from 'react';
import { usePlaybackController } from './usePlayback';
import { useSessionStore } from '@/store/sessionStore';

/** True when the key press belongs to a text field rather than the page. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** Space play/pause, arrows step, Home/End restart/finish, R new random input. */
export function useKeyboardShortcuts(): void {
  const controller = usePlaybackController();
  const regenerate = useSessionStore((s) => s.regenerate);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case ' ':
          e.preventDefault();
          controller.toggle();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          controller.stepBack();
          break;
        case 'ArrowRight':
          e.preventDefault();
          controller.stepForward();
          break;
        case 'Home':
          e.preventDefault();
          controller.restart();
          break;
        case 'End':
          e.preventDefault();
          controller.finish();
          break;
        case 'r':
        case 'R':
          regenerate();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [controller, regenerate]);
}
