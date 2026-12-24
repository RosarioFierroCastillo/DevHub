import type { Config } from 'tailwindcss';

/** Plain var() colours cannot be combined with an opacity such as bg-surface/95 */
const token = (name: string) => `color-mix(in srgb, var(--color-${name}) calc(<alpha-value> * 100%), transparent)`;
const readable = (name: string) => `color-mix(in srgb, var(--color-${name}) 80%, var(--color-text))`;

export default {
  content: ['./index.html', './src/**/*.{vue,ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        primary: token('primary'),
        background: token('background'),
        surface: token('surface'),
        text: token('text'),
        muted: token('muted'),
        border: token('border'),
        accent: token('accent'),
        success: token('success'),
        warning: token('warning'),
        danger: token('danger'),
      },
      // Slightly closer to the text colour so it stays readable (AA) on a tint of itself
      textColor: {
        success: readable('success'),
        warning: readable('warning'),
        danger: readable('danger'),
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'Liberation Mono',
          'Courier New',
          'monospace',
        ],
      },
      borderRadius: {
        brand: 'var(--radius-base)',
      },
    },
  },
  plugins: [],
} satisfies Config;
