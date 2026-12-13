import { useCallback, useEffect, useRef, useState } from 'react';
import type { InputSchema } from '@/engine/registry';
import { useSessionStore } from '@/store/sessionStore';
import { asRecord, InputPanel } from './InputPanel';

/** Same value, for the shapes a field can hold: a number, a string, or a list of numbers. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  return a === b;
}

/**
 * The staged edit, and what counts as pending.
 *
 * Held here rather than in either surface that shows it, because the rule — Run is the only
 * commit — is the thing worth having once and the chrome around it is not.
 *
 * Each surface owns ONE of these and hands it to the form, rather than the button and the form
 * each calling it: the dot on the button and the fields in the form are two views of the same
 * staged edit, and when they held one apiece, typing moved a value the dot could not see. The
 * popover and the panel's Input tab are mutually exclusive by breakpoint, so the only way to hold
 * two staged edits at once is to resize across `lg` mid-type, which drops the one you cannot see
 * and leaves the store, the one real truth, untouched.
 */
export function useStagedInput() {
  const input = useSessionStore((s) => s.input);
  const setInput = useSessionStore((s) => s.setInput);
  const regenerate = useSessionStore((s) => s.regenerate);
  // A staged edit is about the input that was on screen when it was typed. Randomise, the size
  // slider, a graph kind and a preset each put a different input on screen, so the staged text
  // is about something that is no longer there and goes with it; Run drops it the same way, by
  // writing the input it staged. Held as a pair with the input it was typed against rather than
  // cleared when that input changes, because whether an edit still applies is a question about
  // this render and not an event to react to.
  const [edit, setEdit] = useState<{ of: unknown; values: Record<string, unknown> }>({
    of: input,
    values: {},
  });
  const staged = edit.of === input ? edit.values : {};
  const record = asRecord(input);
  // Only a value that differs from the one that ran counts as pending: typing a number back to
  // what it already was is not an edit, and a dot that lies is worse than no dot.
  const pending = Object.keys(staged).filter((key) => !same(staged[key], record[key]));
  return {
    staged,
    pending,
    regenerate,
    stage: (key: string, value: unknown) => {
      setEdit({ of: input, values: { ...staged, [key]: value } });
    },
    run: () => {
      if (pending.length === 0) return;
      // Nothing to clear: a run that takes puts a different input on screen, which is already the
      // test for whether the staged values still apply. A run the whole-input rule refuses leaves
      // the input as it was, so the edit — and the dot, and the reason in the band — stay put,
      // which is what a reader who has just been told why needs in order to fix it.
      setInput({ ...record, ...staged });
    },
  };
}

/**
 * The fields, Run, Randomise, and the sentence that says an edit has not taken yet.
 *
 * Exported so the reference panel's Input tab is the same form as the popover rather than a second
 * one that drifts from it.
 */
export function InputForm({
  schema,
  staging,
}: {
  schema: InputSchema;
  staging: ReturnType<typeof useStagedInput>;
}) {
  const { staged, stage, pending, run, regenerate } = staging;
  return (
    <>
      <InputPanel schema={schema} staging={{ staged, stage }} />
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={run}
          disabled={pending.length === 0}
          title={pending.length === 0 ? 'Nothing edited since the last run' : 'Run this input'}
        >
          Run
        </button>
        <button type="button" className="btn" onClick={regenerate} title="New random input (R)">
          Randomise
        </button>
      </div>
      {pending.length > 0 && (
        <p
          className="border-border text-ink mt-3 flex items-start gap-1.5 border-t pt-2.5 text-[11.5px]"
          data-testid="input-pending-note"
        >
          <svg
            viewBox="0 0 24 24"
            width="13"
            height="13"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2.4"
            className="mt-[1px] shrink-0"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5" />
            <path d="M12 16h.01" />
          </svg>
          <span>Edited. The drawing still shows the input that last ran.</span>
        </p>
      )}
    </>
  );
}

/**
 * The input, on its own button, with the gap between editing and running said at the control.
 *
 * The panel used to be a card at the foot of the rail, below the code and the narration, where it
 * was both the least important thing on the page and the only one that could change everything
 * above it. Worse, a value applied the moment the box lost focus, so the only way to learn that
 * an edit had not taken was a line of red under the canvas — three cards away from the box that
 * caused it.
 *
 * Here the edit is staged and Run is the only commit, which gives the two states names and a
 * place to say them: a dot on the button while something is typed and unrun, and the reason
 * beside the field it belongs to. Closing the popover changes nothing, so a stray click costs
 * nothing; the staged values are still there when it reopens.
 *
 * This is the phone's surface for it. Above `lg` the reference panel carries the same form on a
 * tab, so the header does not offer a second way in beside it.
 */
export function InputButton({ schema }: { schema: InputSchema }) {
  const staging = useStagedInput();
  const { pending } = staging;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const popover = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Stopped here, or the window handler would also take Escape as "close the shortcuts".
      e.stopPropagation();
      close();
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (popover.current?.contains(target) === true) return;
      if (button.current?.contains(target) === true) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, close]);

  return (
    <div className="relative lg:hidden">
      <button
        ref={button}
        type="button"
        className={open ? 'btn btn-on' : 'btn'}
        aria-expanded={open}
        aria-controls="input-popover"
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="13"
          height="13"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
        >
          <path d="M4 7h16M4 12h10M4 17h6" />
        </svg>
        Input
        {pending.length > 0 && (
          <span
            className="h-1.5 w-1.5 rounded-full"
            // The accent, not a warning colour: this is not a problem, it is an action waiting —
            // and the state fills are tuned to carry ink on a canvas, not to be read as a 6px
            // mark on the page's own surface, where amber comes out at 2:1.
            style={{ background: 'var(--color-accent)' }}
            data-testid="input-pending-dot"
            // Said in words too: a dot is a colour, and a colour is not a sentence.
            aria-label="edited, not yet run"
            role="img"
          />
        )}
      </button>
      {open && (
        <div
          ref={popover}
          id="input-popover"
          className="card absolute top-full right-0 z-30 mt-2 w-[min(310px,calc(100vw-2rem))] p-3.5 text-left shadow-lg"
          data-testid="input-popover"
        >
          <InputForm schema={schema} staging={staging} />
        </div>
      )}
    </div>
  );
}
