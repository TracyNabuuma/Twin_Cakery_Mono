import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themes, resolveThemeName, type Theme, type ThemeMode, type ThemeName } from './tokens';

const STORAGE_KEY = 'tc.themeMode';

type ThemeContextValue = {
  theme: Theme;
  name: ThemeName;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: themes.light,
  name: 'light',
  mode: 'system',
  setMode: () => {},
});

export function ThemeProvider({
  children,
  initialMode = 'system',
}: {
  children: ReactNode;
  initialMode?: ThemeMode;
}) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const name = resolveThemeName(mode, system);

  useEffect(() => {
    let cancelled = false;
    loadThemeMode().then((stored) => {
      if (!cancelled && stored !== initialMode) setModeState(stored);
    });
    return () => {
      cancelled = true;
    };
  }, [initialMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: themes[name],
      name,
      mode,
      setMode: (next) => {
        setModeState(next);
        AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      },
    }),
    [mode, name],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export async function loadThemeMode(): Promise<ThemeMode> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // fall through to default
  }
  return 'system';
}
