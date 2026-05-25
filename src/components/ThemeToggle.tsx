import { useState, useEffect } from 'react';

type Theme = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'theme-preference';

function getStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // localStorage unavailable
  }
  return 'system';
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', theme);
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(getStoredTheme);

  useEffect(() => {
    applyTheme(theme);
    try {
      if (theme === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, theme);
      }
    } catch {
      // localStorage unavailable
    }
  }, [theme]);

  // Apply stored theme on mount (before first paint is handled by the inline script in index.html)
  useEffect(() => {
    applyTheme(getStoredTheme());
  }, []);

  function cycleTheme() {
    setTheme((current) => {
      if (current === 'system') return 'light';
      if (current === 'light') return 'dark';
      return 'system';
    });
  }

  const icon = theme === 'light' ? '☀️' : theme === 'dark' ? '🌙' : '🖥️';
  const label = theme === 'light' ? 'Light mode' : theme === 'dark' ? 'Dark mode' : 'System theme';

  return (
    <button
      className="theme-toggle"
      onClick={cycleTheme}
      aria-label={`Theme: ${label}. Click to change.`}
      title={label}
      type="button"
    >
      <span className="theme-toggle__icon">{icon}</span>
    </button>
  );
}
