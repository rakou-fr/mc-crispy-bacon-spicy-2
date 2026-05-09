/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        mcdo: {
          green:      '#27A737',
          'green-dark': '#1E7A28',
          'green-light': '#E8F5EA',
          gold:       '#FFC72C',
          red:        '#DA291C',
        },
      },
      fontFamily: {
        sans: ['"Speedee"', '"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};