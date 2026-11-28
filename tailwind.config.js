/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      screens: {
        'xs': '480px',
        '3xl': '1920px',
        '4xl': '2560px',
      },
      spacing: {
        '4.5': '1.125rem',
        '8.5': '2.125rem',
        '13': '3.25rem',
        '18': '4.5rem',
        '22': '5.5rem',
      },
      colors: {
        netflix: {
          red: '#E50914',
          redHover: '#F40612',
          redDark: '#B80710',
          dark: '#07080c',
          black: '#040407',
          card: '#0c0e16',
          cardHover: '#141724',
          muted: '#8b92a5',
          border: 'rgba(255, 255, 255, 0.09)',
        },
        cinema: {
          950: '#07080c',
          900: '#0c0e16',
          850: '#121521',
          800: '#181c2b',
          700: '#23283c',
          600: '#353c56',
        },
        brand: {
          red: '#E50914',
          gold: '#E50914',
          champagne: '#fecdd3',
          amber: '#E50914',
          crimson: '#E50914',
          burgundy: '#99060d',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Bebas Neue', 'Plus Jakarta Sans', 'Montserrat', 'sans-serif'],
        heading: ['Plus Jakarta Sans', 'Inter', 'Montserrat', 'sans-serif'],
        serif: ['Playfair Display', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        'glow-red': '0 0 38px -5px rgba(229, 9, 20, 0.5)',
        'glow-white': '0 0 28px -5px rgba(255, 255, 255, 0.35)',
        'glow-gold': '0 0 35px -6px rgba(229, 9, 20, 0.5)',
        'glow-crimson': '0 0 35px -8px rgba(229, 9, 20, 0.45)',
        'glass-luxury': '0 20px 50px -10px rgba(0, 0, 0, 0.88), inset 0 1px 0 0 rgba(255, 255, 255, 0.12)',
        'netflix-card': '0 18px 40px -8px rgba(0, 0, 0, 0.92), inset 0 1px 0 0 rgba(255, 255, 255, 0.1)',
      },
      letterSpacing: {
        'cinema': '0.15em',
        'grand': '0.2em',
        'tight-title': '-0.02em',
      }
    },
  },
  plugins: [],
}
