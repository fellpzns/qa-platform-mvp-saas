import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: 'var(--surface-canvas)',
        panel: 'var(--surface-panel)',
        subtle: 'var(--surface-subtle)',
        ink: 'var(--ink-primary)',
        muted: 'var(--ink-secondary)',
        brand: 'var(--brand-primary)',
        line: 'var(--line)',
        pass: 'var(--qa-pass)',
        fail: 'var(--qa-fail)',
        warn: 'var(--qa-warn)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
