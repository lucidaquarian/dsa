import { useCallback, useSyncExternalStore } from 'react';
import { usePrefersDark } from './usePrefersDark';

export type ThemeSetting = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'algogarden.theme';
const SYSTEM: ThemeSetting = 'system';
const listeners = new Set<() => void>();

function read(): ThemeSetting {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Writes the setting to the root element so CSS `light-dark()` resolves against it. */
export function applyTheme(setting: ThemeSetting): void {
  if (typeof document === 'undefined') return;
  if (setting === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = setting;
}

/** Applies the stored setting; called once before React mounts so no frame renders unthemed. */
export function initTheme(): void {
  applyTheme(read());
}

export function setTheme(setting: ThemeSetting): void {
  try {
    if (setting === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, setting);
  } catch {
    /* storage may be unavailable; the attribute still applies for this page */
  }
  applyTheme(setting);
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The saved theme setting and a setter; `resolvedDark` folds in the system preference. */
export function useTheme(): {
  setting: ThemeSetting;
  resolvedDark: boolean;
  setSetting: (s: ThemeSetting) => void;
} {
  const setting = useSyncExternalStore(subscribe, read, () => SYSTEM);
  const prefersDark = usePrefersDark();
  const setSetting = useCallback((s: ThemeSetting) => {
    setTheme(s);
  }, []);
  return {
    setting,
    resolvedDark: setting === 'dark' || (setting === 'system' && prefersDark),
    setSetting,
  };
}
