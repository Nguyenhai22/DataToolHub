/** Giao diện "blacklight" – nền tím đen như đèn UV, nhấn tím UV + màu riêng cho từng nhóm. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#07061a', 900: '#0c0b24', 800: '#12112e', 700: '#1a1940', 600: '#23224f' },
        line: '#2b2a5c',
        fg: '#e9e7ff',
        mute: '#9d9acb',
        uv: { DEFAULT: '#8b5cff', soft: '#b79cff', deep: '#5b34d6' },
        ok: '#3ddc97',
        warn: '#ffb547',
        bad: '#ff6b8b',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'IBM Plex Sans', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      keyframes: {
        sweep: { '0%': { backgroundPosition: '120% 0' }, '100%': { backgroundPosition: '-20% 0' } },
      },
      animation: { sweep: 'sweep 2.2s cubic-bezier(.2,.7,.2,1) 0.2s 1 both' },
    },
  },
  plugins: [],
}
