/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        cream: '#FAF8F5',
        sage: {
          50: '#F2F7F6',
          100: '#E1ECEA',
          200: '#C3DAD6',
          300: '#9BC0BA',
          400: '#649F96',
          500: '#2E7D73',
          600: '#24665E',
          700: '#1C514A',
          800: '#163E39',
          900: '#0F2B28',
        },
      },
    },
  },
  plugins: [],
};
