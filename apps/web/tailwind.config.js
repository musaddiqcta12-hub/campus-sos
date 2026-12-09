/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#07070a',
        panel: '#111114',
        raised: '#18181d',
        line: '#2a2a31',
        sos: '#e11d2e',
        'sos-dark': '#991b1b',
        'sos-soft': '#3f1218',
        cream: '#f4f4f2',
        muted: '#a1a1aa',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(225,29,46,.35), 0 10px 40px -10px rgba(225,29,46,.5)',
        card: '0 20px 50px -30px rgba(0,0,0,.9)',
      },
      keyframes: {
        pulseRing: {
          '0%': { boxShadow: '0 0 0 0 rgba(225,29,46,.55)' },
          '70%': { boxShadow: '0 0 0 18px rgba(225,29,46,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(225,29,46,0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        pulseRing: 'pulseRing 1.8s cubic-bezier(.4,0,.6,1) infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
