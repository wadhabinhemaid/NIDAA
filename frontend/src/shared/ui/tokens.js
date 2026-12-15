// JS mirror of tokens.css, for places CSS variables can't reach
// (Leaflet markers, canvas, charts in the Operations Dashboard).
export const colors = {
  emerald900: '#102D2A',
  emerald800: '#103F37',
  inst700: '#07574B',
  teal600: '#178779',
  mint300: '#A8E6D0',
  ivory50: '#F6F4ED',
  sand200: '#D8CBB7',
  gold400: '#C5AA77',
  charcoal: '#142B30',
  white: '#FFFFFF',
  danger: '#A2402F',
};

export const categoryColors = {
  lost: '#178779',
  mobility: '#3C6E9E',
  medical: '#A2402F',
  security: '#7A6232',
  other: '#5E7470',
};

export const radii = { sm: 12, md: 20, lg: 28, xl: 32, pill: 999 };
export const spacing = (n) => n * 8;
export const motion = {
  easeOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
  fast: 160,
  base: 320,
  slow: 640,
};

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
