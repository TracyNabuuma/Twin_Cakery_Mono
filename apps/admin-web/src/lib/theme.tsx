import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cssVariablesBlock, resolveThemeName, themes, type ThemeMode, type ThemeName } from '@twin-cakery/theme';

const MODE_KEY = 'tc.admin.theme';

/** Inject the design-system tokens as CSS variables (single source: packages/theme). */
export function applyThemeCss(): void {
  const id = 'tc-theme-vars';
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = [
    cssVariablesBlock(':root', themes.light),
    cssVariablesBlock("[data-theme='dark']", themes.dark),
  ].join('\n');
  document.head.appendChild(style);
}

type ThemeContextValue = {
  mode: ThemeMode;
  name: ThemeName;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  name: 'light',
  setMode: () => {},
});

function readMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(MODE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // ignore
  }
  return 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readMode);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false,
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const name = resolveThemeName(mode, systemDark ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', name);
  }, [name]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      name,
      setMode: (next) => {
        setModeState(next);
        try {
          window.localStorage.setItem(MODE_KEY, next);
        } catch {
          // ignore
        }
      },
    }),
    [mode, name],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode(): ThemeContextValue {
  return useContext(ThemeContext);
}
