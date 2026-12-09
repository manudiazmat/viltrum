import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useApp } from '../../state/app';
import { dark, light, type Palette } from './tokens';

interface Theme {
  c: Palette;
  scheme: 'dark' | 'light';
}

const ThemeContext = createContext<Theme>({ c: dark, scheme: 'dark' });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const pref = useApp((s) => s.settings.theme);
  const system = useColorScheme();
  const scheme: 'dark' | 'light' = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  const value = useMemo(() => ({ c: scheme === 'light' ? light : dark, scheme }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
