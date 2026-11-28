import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'syncwatch_theme';
const THEME_EVENT = 'syncwatch:theme-change';

function getCurrentTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function applyTheme(theme: ThemeMode) {
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.classList.toggle('dark', theme === 'dark');
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(getCurrentTheme);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail;
      setTheme(detail || getCurrentTheme());
    };
    window.addEventListener(THEME_EVENT, handler);
    return () => window.removeEventListener(THEME_EVENT, handler);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  }, []);

  return { theme, toggleTheme, setTheme: applyTheme };
}
