/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: '#FAF5EC',
        'parchment-deep': '#F3EAD9',
        terracotta: '#C85A32',
        'terracotta-dark': '#A94723',
        turmeric: '#D99B26',
        'turmeric-soft': '#FBF1D9',
        cardamom: '#4E6E58',
        'cardamom-soft': '#EBF2ED',
        tamarind: '#2D1E17',
        'tamarind-muted': '#6B554B',
        clay: '#E6DAC8',
      },
      fontFamily: {
        serif: ['Fraunces', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 8px 30px -12px rgba(45, 30, 23, 0.12)',
      },
    },
  },
  plugins: [],
}
