/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef3f8', 100: '#dce6f0', 200: '#b9cce0', 500: '#3a6591', 600: '#2b5079', 700: '#1f3b57', 800: '#172c41', 900: '#0f1d2b' },
      },
      fontFamily: { sans: ['Inter', 'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'sans-serif'] },
    },
  },
  plugins: [],
};
