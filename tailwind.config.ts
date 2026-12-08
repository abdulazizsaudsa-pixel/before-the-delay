import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx}', './standalone/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#0a1424', 900: '#0f1d33', 850: '#132440', 800: '#172b4a', 700: '#21385d', 600: '#2d4874', 400: '#8aa0c2', 300: '#b4c3da' },
        canvas: '#f3f5f8',
        line: '#e2e7ee',
        // chart entities (validated on white: CVD ΔE ≥ 12.6 all pairs)
        s: { base: '#94a3b8', fc: '#257de0', um: '#f47230', rc: '#00b894', rep: '#475569' },
      },
      fontFamily: {
        sans: ['var(--font-sans)', '"IBM Plex Sans Arabic"', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Tahoma', 'sans-serif'],
        mono: ['var(--font-mono)', '"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
export default config;
