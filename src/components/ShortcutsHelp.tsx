import { useEffect, useId, useRef, useState } from 'react';

/** Every shortcut the page listens for, in the order they are worth learning. */
export const SHORTCUTS: readonly [string, string][] = [
  ['Space', 'Play or pause'],
  ['← →', 'Step back or forward'],
  ['Home / End', 'Jump to the start or the end'],
  ['R', 'Generate a new random input'],
];

/**
 * The shortcut list behind a single button.
 *
 * Spelled out along the header, four chips at full weight took more width than the algorithm's
 * name and were read out before it. They are worth showing once and then staying out of the way,
 * so the row keeps a 32px button and the list opens under it.
 *
 * The sentence a screen reader gets is not this panel: it is the always-present description in
 * the header, because the keys work whether or not anyone has opened the panel.
 */
export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Without this the window shortcut handler would also see the key.
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (wrapRef.current?.contains(e.target as Node) === true) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn h-8 w-8 justify-center px-0 font-semibold"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label="Keyboard shortcuts"
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        ?
      </button>
      {open && (
        <div
          id={panelId}
          className="plate absolute right-0 z-20 mt-1.5 w-60 p-3 shadow-lg"
          // The arrows and Home/End inside the panel belong to the panel, not to the playback.
          data-shortcuts="off"
        >
          <p className="panel-title mb-2">Keyboard</p>
          <ul className="flex flex-col gap-1.5">
            {SHORTCUTS.map(([key, what]) => (
              <li key={key} className="flex items-center gap-2.5 text-[13px]">
                <kbd className="border-border bg-surface-alt text-ink shrink-0 rounded-[3px] border px-1.5 py-px font-mono text-[11px]">
                  {key}
                </kbd>
                <span className="text-ink-muted">{what}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
