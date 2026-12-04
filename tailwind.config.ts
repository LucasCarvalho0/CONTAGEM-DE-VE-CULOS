import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0B2545', brand: '#2563EB', soft: '#EFF6FF', accent: '#F97316', accentDark: '#C2410C',
        ok: '#16A34A', err: '#DC2626', bg: '#F8FAFC', muted: '#64748B',
      },
    },
  },
  plugins: [],
};
export default config;
