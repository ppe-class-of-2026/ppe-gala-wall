export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { ink: '#111111', gold: '#D8BC87', ivory: '#F5F1E8', wine: '#641E2B' },
    fontFamily: {
      display: ['"Playfair Display"', '"Noto Serif Thai"', 'Georgia', 'serif'],
      sans: ['Inter', '"Noto Sans Thai"', 'system-ui', 'sans-serif'],
    },
  } },
  plugins: [],
}
