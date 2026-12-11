import { createContext, useContext } from 'react';
import type { Theme } from './types';

export interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const defaultThemeValue: ThemeContextValue = {
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
};

export const ThemeContext = createContext<ThemeContextValue>(defaultThemeValue);

export function useTheme() {
  return useContext(ThemeContext);
}
