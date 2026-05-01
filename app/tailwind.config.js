/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './main.jsx', './App.jsx', './agent/**/*.js', './pipeline/**/*.js', './components/**/*.jsx'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
    },
  },
  plugins: [],
}
