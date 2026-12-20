// Token names kept from v1: "gold" is now white, "wine" a deep red, "flame" the bright red accent.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { ink: '#120403', gold: '#FFFFFF', ivory: '#FFFFFF', wine: '#8E1B12', flame: '#C42B1C' },
    fontFamily: {
      display: ['Alta', 'Italiana', 'Georgia', 'serif'],
      sans: ['Prompt', '"IBM Plex Sans Thai"', 'system-ui', 'sans-serif'],
      script: ['"Pinyon Script"', 'cursive'],
    },
  } },
  plugins: [],
}
