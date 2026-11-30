// How far the user has scrolled through a distance, as a number from 0 to 1.
// Example: scrolled 300px of a 600px distance → 0.5
export function scrollProgress(scrolled: number, distance: number): number {
  if (distance <= 0) return 0; // avoid dividing by zero
  const progress = scrolled / distance; // can be below 0 or above 1
  return Math.min(Math.max(progress, 0), 1); // keep it between 0 and 1
}
