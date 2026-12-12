/**
 * Motion design tokens (mirrors tokens.css 1:1).
 * Use these constants instead of ad-hoc durations, curves or distances.
 */
export const MOTION = {
  easeOut: "cubic-bezier(.22, 1, .36, 1)",
  easeInOut: "cubic-bezier(.65, 0, .35, 1)",
  easeSpring: "cubic-bezier(.34, 1.56, .64, 1)",
  durFast: 160,
  durBase: 340,
  durSlow: 610,
  durHero: 6000,
  rise: 21,
  risePhone: 13,
  stagger: 55,
  staggerPhone: 34,
  countDuration: 1200,
  reviewCountDuration: 1400,
  starStep: 80,
  stepsLineDuration: 1200,
  stepsPhonePopGap: 120,
} as const;
