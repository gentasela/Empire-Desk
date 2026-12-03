// Pure rules for the top bar (header). No Angular, no browser: the widths are measured
// by the component and passed in, so the rules are easy to test.
import { initials } from './members';

// Extra room kept free, so the bar doesn't jump between "fits" and "doesn't fit" when a
// width is off by a pixel (fonts, rounding)
export const FIT_SLACK = 16;

// Do all parts of the wide bar fit next to each other in one row?
// rowWidth = the space inside the bar; parts = widths of everything in the row (brand,
// links, language switch, account button); gap = the space between two parts.
// e.g. 1000 px row, parts 300 + 500 + 40, two gaps of 16 → 872 + 16 slack ≤ 1000 → fits.
export function fitsInOneRow(rowWidth: number, parts: readonly number[], gap: number): boolean {
  const needed = parts.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, parts.length - 1);
  return needed + FIT_SLACK <= rowWidth;
}

// The letters in the account circle, from the email (accounts have no name):
// "arta.berisha@…" → "AB", "owner@…" → "O", "desk-2@…" → "D"
export function accountInitials(email: string): string {
  const local = email.split('@')[0] ?? ''; // the part before "@"
  const words = local.split(/[._\-+]+/).filter((word) => /\p{L}/u.test(word)); // only parts with a letter
  return words.length ? initials(words.join(' ')) : '?';
}

// Which menu item gets the focus after a key in an open menu (null = the key isn't ours).
// ↓ / ↑ go to the next / previous one and wrap around; Home / End go to the first / last.
export function nextMenuIndex(current: number, key: string, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case 'ArrowDown':
      return (current + 1) % count; // after the last comes the first
    case 'ArrowUp':
      return (current - 1 + count) % count; // before the first comes the last
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
