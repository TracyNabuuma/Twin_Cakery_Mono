/** Twin Cakery colour tokens. Sampled from the logo: chocolate #2A1009 and honey gold #E0982C. */
export const themes = {
  light: {
    bg: '#FFFBF5',
    surface: '#FFFFFF',
    header: '#F6E7CC',
    primary: '#E0982C',
    onPrimary: '#2A1009',
    strong: '#2A1009',
    onStrong: '#FFFBF5',
    text: '#2A1009',
    textMuted: '#6E5A4E',
    accentText: '#8A5A0A',
    border: '#EADFD2',
    success: '#2E7D4F',
    danger: '#B3362C',
  },
  dark: {
    bg: '#15100D',
    surface: '#221914',
    header: '#2E2119',
    primary: '#EDAA45',
    onPrimary: '#1C0B05',
    strong: '#F6E7CC',
    onStrong: '#2A1009',
    text: '#F7EEE4',
    textMuted: '#BFAE9F',
    accentText: '#EDAA45',
    border: '#3D2E24',
    success: '#5BBE84',
    danger: '#EF7B70',
  },
} as const;

export type ThemeMode = 'system' | 'light' | 'dark';
export type Theme = { [K in keyof (typeof themes)['light']]: string };
export type ThemeName = 'light' | 'dark';

export const radii = {
  card: 16,
  sheet: 24,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const fonts = {
  heading: 'NunitoSans_700Bold',
  headingSemi: 'NunitoSans_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
} as const;

export function resolveThemeName(mode: ThemeMode, systemScheme: string | null | undefined): ThemeName {
  if (mode === 'light' || mode === 'dark') return mode;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

/** CSS custom properties for the web apps: apply to :root and [data-theme='dark']. */
export function cssVariables(source: Theme): Record<string, string> {
  return {
    '--tc-bg': source.bg,
    '--tc-surface': source.surface,
    '--tc-header': source.header,
    '--tc-primary': source.primary,
    '--tc-on-primary': source.onPrimary,
    '--tc-strong': source.strong,
    '--tc-on-strong': source.onStrong,
    '--tc-text': source.text,
    '--tc-text-muted': source.textMuted,
    '--tc-accent-text': source.accentText,
    '--tc-border': source.border,
    '--tc-success': source.success,
    '--tc-danger': source.danger,
  };
}

export function cssVariablesBlock(selector: string, source: Theme): string {
  const vars = cssVariables(source);
  const body = Object.entries(vars)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `${selector} {\n${body}\n}`;
}
