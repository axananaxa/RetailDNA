/**
 * RetailDNA motion tokens (V4.2). One place for durations and easings used by framer-motion;
 * CSS keyframes in tailwind.config.js use the same values.
 * Reduced motion: <MotionConfig reducedMotion="user"> in App.tsx + the global CSS media query.
 */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN = [0.4, 0, 1, 1] as const;

export const DUR = {
  hover: 0.15,
  press: 0.1,
  enter: 0.2,
  modal: 0.22,
  drawer: 0.28,
  value: 0.4,
  chart: 0.45,
} as const;

/** Content appearing (cards, KPI blocks): fade + 6 px rise. Use with `initial="hidden" animate="show"`. */
export const fadeUp = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.enter, ease: EASE_OUT } },
};

/** Parent that staggers its children a little (KPI rows). Keep short: data must never wait for animation. */
export const stagger = (step = 0.04) => ({
  hidden: {},
  show: { transition: { staggerChildren: step } },
});
