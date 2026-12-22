/** @type {import('tailwindcss').Config} */
const colorVar = (name) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    // Plugin UI lives outside client/src since the plugin-architecture
    // refactor; Tailwind must scan it or its classes are never emitted.
    '../plugins/**/*.{js,ts,jsx,tsx}',
    // Band Class is a package of its own; its built pages carry their classes.
    '../vendor/band-class/lib/esm/ui/**/*.js',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // Variables so Settings > Display can swap the pairing (index.css,
        // html[data-font]); defaults there are Lato / Bebas Neue.
        sans: ['var(--app-font-sans)'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        display: ['var(--app-font-display)'],
      },
      colors: {
        primary: {
          50: colorVar('--color-primary-50'),
          100: colorVar('--color-primary-100'),
          200: colorVar('--color-primary-200'),
          300: colorVar('--color-primary-300'),
          400: colorVar('--color-primary-400'),
          500: colorVar('--color-primary-500'),
          600: colorVar('--color-primary-600'),
          700: colorVar('--color-primary-700'),
          800: colorVar('--color-primary-800'),
          900: colorVar('--color-primary-900'),
          950: colorVar('--color-primary-950'),
        },
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};
