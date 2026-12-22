/**
 * PitchLens theme system.
 *
 * Modes: 'light' | 'dark' | 'system'.
 * - 'light' / 'dark': forced theme, persisted in localStorage.
 * - 'system': follows `window.matchMedia('(prefers-color-scheme: dark)')` and
 *   re-evaluates live whenever the OS theme changes (no refresh required).
 *
 * The theme is applied as early as possible (`src/main.tsx` applies the stored
 * choice before React mounts, and production CSP keeps `script-src 'self'`)
 * so there is no flash of a wrong theme on first paint. Afterwards
 * `applyTheme` keeps <html data-theme=...> and color-scheme in sync, and
 * persists the user choice.
 */

export type Theme = 'light' | 'dark' | 'system';
export type EffectiveTheme = 'light' | 'dark';

const STORAGE_KEY = 'pitchlens.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

let storedTheme: Theme | null = null;
let mediaMatcher: MediaQueryList | null = null;
let mediaAttached = false;
let currentTheme: Theme = 'system';
let currentEffective: EffectiveTheme = 'dark';

type ThemeListener = (effective: EffectiveTheme) => void;
const listeners = new Set<ThemeListener>();

function notifyChange() {
  listeners.forEach((listener) => listener(currentEffective));
}

/** Resolve the effective theme for 'system' mode right now. */
export function resolveSystemTheme(): EffectiveTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

/** Read the persisted theme, falling back to 'system'. */
export function getStoredTheme(): Theme {
  if (storedTheme) return storedTheme;
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === 'light' || raw === 'dark' || raw === 'system') {
        storedTheme = raw;
        return raw;
      }
    } catch {
      // localStorage unavailable (sandboxed context) → fall through.
    }
  }
  return 'system';
}

/** Persist a theme choice. */
export function setStoredTheme(theme: Theme): void {
  storedTheme = theme;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore quota / unavailable storage
    }
  }
}

/** Apply an effective theme to the document: data-theme + color-scheme. */
function applyEffectiveTheme(effective: EffectiveTheme): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.dataset.theme = effective;
  html.style.colorScheme = effective;

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', effective);
}

/** Apply a theme mode to the document: data-theme + color-scheme. */
export function applyTheme(theme: Theme): void {
  const effective = theme === 'system' ? resolveSystemTheme() : theme;
  applyEffectiveTheme(effective);
}

/** The effective theme currently applied (useful for canvas charts). */
export function getEffectiveTheme(): EffectiveTheme {
  return currentTheme === 'system' ? resolveSystemTheme() : currentTheme;
}

function handleMediaChange() {
  if (getStoredTheme() !== 'system') return;
  const effective = resolveSystemTheme();
  currentEffective = effective;
  applyEffectiveTheme(effective);
  notifyChange();
}

function ensureSystemListener(): void {
  if (mediaAttached) return;
  if (typeof window === 'undefined' || !window.matchMedia) return;
  mediaMatcher = window.matchMedia(DARK_QUERY);
  if (typeof mediaMatcher.addEventListener === 'function') {
    mediaMatcher.addEventListener('change', handleMediaChange);
  } else if (typeof mediaMatcher.addListener === 'function') {
    // Fallback for older browsers.
    mediaMatcher.addListener(handleMediaChange);
  }
  mediaAttached = true;
}

function removeSystemListener(): void {
  if (!mediaAttached || !mediaMatcher) return;
  if (typeof mediaMatcher.removeEventListener === 'function') {
    mediaMatcher.removeEventListener('change', handleMediaChange);
  } else if (typeof mediaMatcher.removeListener === 'function') {
    mediaMatcher.removeListener(handleMediaChange);
  }
  mediaAttached = false;
  mediaMatcher = null;
}

/**
 * Initialize the theme system. Call once at app bootstrap (before React
 * renders). Returns the effective theme currently applied and a cleanup
 * function to stop listening to OS theme changes.
 */
export function initTheme(): {
  theme: Theme;
  effective: EffectiveTheme;
  dispose: () => void;
} {
  const theme = getStoredTheme();
  currentTheme = theme;
  currentEffective = theme === 'system' ? resolveSystemTheme() : theme;
  applyEffectiveTheme(currentEffective);
  ensureSystemListener();

  return {
    theme,
    effective: currentEffective,
    dispose: () => {
      // Keep listening while any subscriber (charts, provider) is attached.
      if (listeners.size === 0) removeSystemListener();
    },
  };
}

/** Switch to a new theme. Persists and applies immediately. */
export function setTheme(theme: Theme): void {
  setStoredTheme(theme);
  currentTheme = theme;
  currentEffective = theme === 'system' ? resolveSystemTheme() : theme;
  ensureSystemListener();
  applyEffectiveTheme(currentEffective);
  notifyChange();
}

/** Register a listener invoked whenever the effective theme changes. */
export function onThemeChange(listener: ThemeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ---------- React theme provider ----------

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext<{
  theme: Theme;
  effective: EffectiveTheme;
  systemTheme: EffectiveTheme;
  setTheme: (theme: Theme) => void;
} | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => getStoredTheme());
  const [systemTheme, setSystemTheme] = useState<EffectiveTheme>(() =>
    resolveSystemTheme(),
  );
  const [effective, setEffective] = useState<EffectiveTheme>(() => {
    const stored = getStoredTheme();
    return stored === 'system' ? resolveSystemTheme() : stored;
  });

  useEffect(() => {
    const { dispose } = initTheme();
    const unsub = onThemeChange((next) => {
      setEffective(next);
      setThemeState(getStoredTheme());
      setSystemTheme(resolveSystemTheme());
    });

    // The settings hint should show the live OS theme even when the user has
    // explicitly forced light/dark.
    const mq = window.matchMedia(DARK_QUERY);
    const onSystemChange = () => {
      setSystemTheme(resolveSystemTheme());
    };
    mq.addEventListener?.('change', onSystemChange);

    return () => {
      mq.removeEventListener?.('change', onSystemChange);
      unsub();
      dispose();
    };
  }, []);

  const setThemeVal = useCallback((nextTheme: Theme) => {
    setTheme(nextTheme);
    setThemeState(nextTheme);
    setEffective(nextTheme === 'system' ? resolveSystemTheme() : nextTheme);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, effective, systemTheme, setTheme: setThemeVal }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): {
  theme: Theme;
  effective: EffectiveTheme;
  systemTheme: EffectiveTheme;
  setTheme: (theme: Theme) => void;
} {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
