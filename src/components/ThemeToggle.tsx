import { useTheme, type ThemeSetting } from '@/hooks/useTheme';

const OPTIONS: { value: ThemeSetting; label: string; icon: React.ReactNode }[] = [
  {
    value: 'system',
    label: 'System theme',
    icon: (
      <path d="M2 3h12v8H2zM6 13h4M8 11v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    ),
  },
  {
    value: 'light',
    label: 'Light theme',
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M3 13l1.5-1.5M11.5 4.5L13 3" />
      </g>
    ),
  },
  {
    value: 'dark',
    label: 'Dark theme',
    icon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" fill="currentColor" />,
  },
];

/** Three-way theme switch: follow the system, or pin light or dark. */
export function ThemeToggle() {
  const { setting, setSetting } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="border-border bg-surface-alt inline-flex rounded-full border p-0.5"
    >
      {OPTIONS.map((o) => {
        const active = setting === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => {
              setSetting(o.value);
            }}
            className={
              'flex h-6 w-7 items-center justify-center rounded-full transition ' +
              (active
                ? 'bg-surface-raised text-accent-ink shadow-sm'
                : 'text-ink-muted hover:text-ink')
            }
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              {o.icon}
            </svg>
          </button>
        );
      })}
    </div>
  );
}
