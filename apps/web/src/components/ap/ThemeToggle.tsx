'use client';

import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'ap-theme';

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = (localStorage.getItem(KEY) as Theme | null) ?? 'light';
    setTheme(stored);
    document.documentElement.setAttribute('data-theme', stored);
    setMounted(true);
  }, []);

  function toggle() {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(KEY, next);
  }

  if (!mounted) {
    return <span style={{ width: 44, display: 'inline-block' }} aria-hidden />;
  }

  return (
    <button
      onClick={toggle}
      className="mono faint"
      style={{
        fontSize: 'var(--t-xs)',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        padding: '2px 6px',
        border: '1px solid var(--rule-soft)',
      }}
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
      title={`switch to ${theme === 'light' ? 'dark' : 'light'}`}
    >
      {theme === 'light' ? '◐ light' : '◑ dark'}
    </button>
  );
}
