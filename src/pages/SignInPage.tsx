import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { SignInBackdrop } from '@/components/SignInBackdrop';
import { announceArrival } from '@/lib/announceArrival';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { signIn, useVisitor } from '@/hooks/useVisitor';
import { EMAIL_MAX, NAME_MAX, sanitizeEmail, sanitizeName } from '@/lib/visitorInput';

/**
 * Where a deep link is kept while the visitor is at the door, so that following a shared link
 * to an algorithm page lands on that page rather than dumping them on the home screen.
 *
 * It only ever returns a path of this app's own. The state is router state rather than anything
 * a visitor types, so this is not holding off an attack; it is refusing to grow into one. A
 * redirect target that is allowed to be an arbitrary string is how a sign-in screen turns into
 * an open redirect later, and `//evil.example` is the form that takes — a protocol-relative URL
 * that `startsWith('/')` happily waves through.
 */
export function intendedPath(state: unknown): string {
  if (typeof state !== 'object' || state === null) return '/';
  const from = (state as { from?: unknown }).from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

export function SignInPage() {
  useDocumentTitle('Sign in · AlgoGarden');
  const { signedIn } = useVisitor();
  const location = useLocation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const target = intendedPath(location.state);

  // Already through the door: the screen has nothing to ask, so it does not ask it. `replace`
  // keeps the gate out of the history, where Back would otherwise bounce off it.
  if (signedIn) return <Navigate to={target} replace />;

  return (
    // `min-h-full` with the scroll on this element, not `h-full` with `overflow-hidden`: on a
    // short window the card is taller than the viewport, and a gate you cannot scroll is a gate
    // whose button you cannot reach.
    <div className="scroll-thin bg-surface relative min-h-full overflow-y-auto">
      <SignInBackdrop />

      {/*
        The scrim, mixed from the ground token itself rather than from a fixed black or white, so
        it is a pale wash in the light theme and a dark one in the dark theme with no media query
        and no second set of values. It is heaviest on the left, under the card, and lightest on
        the right, where the settled tail of the sort is — the picture stays legible exactly where
        nothing is sitting on top of it.
      */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 lg:hidden"
        style={{
          background: 'color-mix(in srgb, var(--color-surface) 86%, transparent)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden lg:block"
        style={{
          background:
            'radial-gradient(135% 105% at 50% 46%, color-mix(in srgb, var(--color-surface) 93%, transparent) 0%, color-mix(in srgb, var(--color-surface) 85%, transparent) 40%, color-mix(in srgb, var(--color-surface) 60%, transparent) 76%, color-mix(in srgb, var(--color-surface) 48%, transparent) 100%)',
        }}
      />

      <div className="relative flex min-h-full flex-col">
        <main id="main" className="flex flex-1 items-center justify-center px-5 py-10 lg:py-14">
          <form
            noValidate
            data-testid="sign-in-form"
            onSubmit={(e) => {
              e.preventDefault();
              // Checked with the same two functions the Worker uses, so the field cannot accept
              // something the endpoint will then silently drop.
              const cleanName = sanitizeName(name);
              const cleanEmail = sanitizeEmail(email);
              if (cleanName === null || cleanEmail === null) {
                setErrors({
                  ...(cleanName === null
                    ? { name: 'Enter a name to go in — anything you like.' }
                    : {}),
                  ...(cleanEmail === null
                    ? { email: 'Enter an email address, so Abinesh knows who came by.' }
                    : {}),
                });
                return;
              }
              signIn(cleanName);
              // Fire and forget, and deliberately after the name is stored: if the call throws,
              // hangs or is blocked, the visitor is already in.
              announceArrival(cleanName, cleanEmail);
              void navigate(target, { replace: true });
            }}
            // `--shadow-card` rather than a slate drop of its own: a hand-rolled shadow tuned
            // over the light ground disappears entirely over the dark one, leaving a 1px border
            // to lift the card off a busy picture. The border and the raised surface do that
            // work in both themes; the shadow only seats it.
            className="card flex w-full max-w-[430px] flex-col gap-5 p-6 sm:p-8"
          >
            <div className="flex items-center gap-2">
              <span
                className="bg-sprout-soft flex h-7 w-7 items-center justify-center rounded-[9px]"
                aria-hidden="true"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--color-sprout-ink)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 21v-8" />
                  <path d="M12 13c-4 0-6-3-6-7 4 0 6 3 6 7z" />
                  <path d="M12 13c4 0 6-3 6-7-4 0-6 3-6 7z" />
                </svg>
              </span>
              <span className="text-[15px] font-semibold tracking-tight">AlgoGarden</span>
            </div>

            {/* Counted, never written down — the same rule the home page states: a typed figure
                goes stale the first time a category grows. */}
            <p className="text-sprout-ink -mt-1 flex items-center gap-2 text-[12px] font-bold tracking-[0.08em]">
              <span className="bg-sprout h-2 w-2 rounded-full" aria-hidden="true" />
              {registry.all.length} ALGORITHMS · {registry.byCategory().length} TOPICS
            </p>

            <h1 className="text-[27px] leading-[1.1] font-extrabold tracking-[-0.025em] text-balance sm:text-[30px]">
              Leave a name at the door.
            </h1>

            <p className="text-ink-muted text-[14.5px] leading-relaxed text-pretty">
              There are no accounts here and no password to forget. The name is what the curriculum
              greets you by and keeps your finished pages under; the address is so Abinesh knows who
              is using it.
            </p>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="visitor-name" className="text-[13px] font-semibold">
                What to call you
              </label>
              <input
                id="visitor-name"
                name="name"
                type="text"
                autoComplete="nickname"
                autoFocus
                maxLength={NAME_MAX}
                placeholder="Ada"
                value={name}
                aria-invalid={errors.name !== undefined}
                aria-describedby={errors.name === undefined ? 'visitor-note' : 'name-error'}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name !== undefined)
                    setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                className="field h-11 w-full px-3 text-[15px]"
              />
              {errors.name !== undefined && (
                <p
                  id="name-error"
                  role="alert"
                  className="text-[12.5px] leading-snug"
                  style={{ color: 'var(--color-state-error)' }}
                >
                  {errors.name}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="visitor-email" className="text-[13px] font-semibold">
                Your email address
              </label>
              <input
                id="visitor-email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                maxLength={EMAIL_MAX}
                placeholder="ada@example.com"
                value={email}
                aria-invalid={errors.email !== undefined}
                aria-describedby={errors.email === undefined ? 'visitor-note' : 'email-error'}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email !== undefined)
                    setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                className="field h-11 w-full px-3 text-[15px]"
              />
              {errors.email !== undefined && (
                <p
                  id="email-error"
                  role="alert"
                  className="text-[12.5px] leading-snug"
                  style={{ color: 'var(--color-state-error)' }}
                >
                  {errors.email}
                </p>
              )}
            </div>

            <button type="submit" className="btn btn-primary h-11 w-full gap-2 text-[15px]">
              Enter the garden
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h13M13 6l6 6-6 6" />
              </svg>
            </button>

            <p
              id="visitor-note"
              className="border-border text-ink-muted border-t pt-4 font-mono text-[11.5px] leading-relaxed"
            >
              No account and no password — nothing here checks either field. Your name is kept in
              this browser so the app can greet you, and your name and address are both sent to
              Abinesh, who gets one note a day listing who came by. Nothing is ever sent to the
              address you give, and it is not passed on to anyone else.
            </p>
          </form>
        </main>

        <footer className="text-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-5 text-[11.5px] lg:px-[7%]">
          <span>© {new Date().getFullYear()} Abinesh Solairaj</span>
          <span className="font-mono opacity-80">dsa.abineshsolairaj.com</span>
        </footer>
      </div>
    </div>
  );
}
