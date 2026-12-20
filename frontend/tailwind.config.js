/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{vue,js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Prompt"', '"Sarabun"', 'sans-serif'],
        sarabun: ['"TH SarabunPSK"', '"TH Sarabun New"', '"Sarabun"', 'sans-serif']
      }
    }
  },
  plugins: []
}
