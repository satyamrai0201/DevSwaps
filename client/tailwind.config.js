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
          purple: '#4B22BE',
          violet: '#6C3BFF',
          yellow: '#F8D448',
          pink: '#EE7EB0',
          orange: '#F0924D',
          dark: '#0A0A0A',
          card: '#F9F9FA',
          bg: '#E5E7EB',
          subtle: '#F3F4F6'
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Manrope', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '3xl': '24px',
        '4xl': '32px',
        '5xl': '40px',
      },
      boxShadow: {
        'wollo': '0 20px 40px -15px rgba(75, 34, 190, 0.15)',
        'wollo-card': '0 8px 30px rgba(0, 0, 0, 0.04)',
        'wollo-pop': '0 12px 32px rgba(108, 59, 255, 0.25)',
      }
    },
  },
  plugins: [],
}
