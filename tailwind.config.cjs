/** Tailwind configuration */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx}",
    "./public/index.html",
  ],
  theme: {
    extend: {
      colors: {
        'ciano-neon': '#00F0FF',
        'verde-esmeralda': '#00FF88',
        'ambar': '#FF6B00',
        'roxo-magenta': '#C084FC',
      },
    },
  },
  plugins: [],
}