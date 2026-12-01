/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        wollo: {
          purple: 'var(--brand-deep)',
          violet: 'var(--brand-primary)',
          yellow: 'var(--accent)',
          pink: 'var(--brand-strong)',
          orange: 'var(--accent-warm)',
          dark: 'var(--color-ink)',
          card: 'var(--surface-card)',
          bg: 'var(--surface-page)',
          subtle: 'var(--surface-muted)'
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['.6875rem', { lineHeight: '1rem' }],
        xs: ['.75rem', { lineHeight: '1.125rem' }],
        sm: ['.875rem', { lineHeight: '1.375rem' }],
        base: ['1rem', { lineHeight: '1.625rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.875rem' }],
      },
      borderRadius: {
        '3xl': 'var(--radius-card)',
        '4xl': 'var(--radius-panel)',
        '5xl': '2.5rem',
      },
      boxShadow: {
        'wollo': 'var(--shadow-panel)',
        'wollo-card': 'var(--shadow-card)',
        'wollo-pop': 'var(--shadow-primary)',
        'soft': 'var(--shadow-card)',
      }
    },
  },
  plugins: [],
}
