import { blackA, green, mauve, violet } from '@radix-ui/colors';
import animate from 'tailwindcss-animate';

// The Radix colors and keyframes of reka-ui's own stories (`.histoire/tailwind.config.js`).
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.vue'],
  theme: {
    extend: {
      colors: { ...blackA, ...mauve, ...violet, ...green },
      keyframes: {
        slideDown: {
          from: { height: 0 },
          to: { height: 'var(--reka-accordion-content-height)' },
        },
        slideUp: {
          from: { height: 'var(--reka-accordion-content-height)' },
          to: { height: 0 },
        },
      },
      animation: {
        slideDown: 'slideDown 300ms cubic-bezier(0.87, 0, 0.13, 1)',
        slideUp: 'slideUp 300ms cubic-bezier(0.87, 0, 0.13, 1)',
      },
    },
  },
  plugins: [animate],
};
