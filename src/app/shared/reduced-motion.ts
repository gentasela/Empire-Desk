// True when the user asked their system for less motion
// (Settings → Accessibility → Reduce motion). Then we skip scroll animations.
export function prefersReducedMotion(): boolean {
  // matchMedia checks a CSS media query from TypeScript.
  // "?." because some environments (like tests) don't have matchMedia.
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
