'use client';

import * as React from 'react';

export type ErpTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: ErpTheme;
  setTheme: (theme: ErpTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'viora-erp-theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ErpTheme>('light');

  React.useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const initial: ErpTheme =
      saved === 'dark' || saved === 'light' ? saved : 'light';
    setThemeState(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  const setTheme = React.useCallback((next: ErpTheme) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useErpTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useErpTheme must be used inside ThemeProvider');
  }
  return ctx;
}
