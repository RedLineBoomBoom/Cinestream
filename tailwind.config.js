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
          red: '#0284C7',
          redHover: '#0EA5E9',
          redDark: '#0369A1',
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
          red: '#0284C7',
          gold: '#22D3EE',
          champagne: '#7DD3FC',
          amber: '#38BDF8',
          crimson: '#0891B2',
          burgundy: '#1E3A8A',
        },
        nova: {
          cyan: '#22D3EE',
          sky: '#0EA5E9',
          azure: '#0284C7',
          deep: '#0369A1',
          indigo: '#6366F1',
          ice: '#BAE6FD',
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
        'glow-red': '0 0 38px -5px rgba(14, 165, 233, 0.48)',
        'glow-white': '0 0 28px -5px rgba(255, 255, 255, 0.35)',
        'glow-gold': '0 0 35px -6px rgba(34, 211, 238, 0.48)',
        'glow-crimson': '0 0 35px -8px rgba(99, 102, 241, 0.45)',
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
