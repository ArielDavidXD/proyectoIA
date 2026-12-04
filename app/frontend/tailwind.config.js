/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        serif: ['Instrument Serif', 'Fraunces', 'ui-serif', 'Georgia', 'serif'],
      },
      colors: {
        canvas: '#FAF9F6',
        ink: '#1C1B19',
        night: '#141719',
        parchment: '#EDEAE3',
        brand: {
          DEFAULT: '#0F6E63',
          light: '#4FB3A6',
          dark: '#0B544C',
        },
        hairline: '#E3E0D7',
        'hairline-dark': '#2E3332',
        subtle: '#6E6A62',
        'subtle-dark': '#A8A69E',
      },
      borderColor: {
        DEFAULT: 'hairline',
      },
      animation: {
        rise: 'rise 220ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 180ms ease-out both',
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
      },
      maxWidth: {
        content: '78rem',
      },
    },
  },
  plugins: [],
}
