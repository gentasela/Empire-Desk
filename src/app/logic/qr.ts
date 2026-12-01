// Pure rules for the live QR card on /me: time, countdown and drawing.
// No Angular, no browser, no QR library: everything is passed in, so it's easy to test.
import { MembershipStatus } from './membership';

// The backend makes a new code every 30 seconds
export const WINDOW_SECONDS = 30;

// ---- Server time ----

// How far the phone's clock is from the server's, in milliseconds.
// serverTime = what the server said; localNow = Date.now() when the answer arrived.
// e.g. the phone is 5 seconds behind → +5000. (The answer's travel time is ignored:
// a fraction of a second, and the desk accepts the previous window anyway.)
export function clockOffset(serverTime: string, localNow: number): number {
  return Date.parse(serverTime) - localNow;
}

// "Now" on the server's clock, worked out from the phone's clock and the offset
export function serverNow(localNow: number, offset: number): number {
  return localNow + offset;
}

// ---- Countdown ----

// Whole seconds until the code changes, for the countdown: 30 … 1, then 0 when it's over
export function secondsLeft(expiresAt: string, now: number): number {
  const ms = Date.parse(expiresAt) - now;
  return Math.max(0, Math.min(WINDOW_SECONDS, Math.ceil(ms / 1000)));
}

// How full the countdown ring is: 1 = a fresh code, 0 = time to change
export function countdownFraction(expiresAt: string, now: number): number {
  const ms = Date.parse(expiresAt) - now;
  return Math.max(0, Math.min(1, ms / (WINDOW_SECONDS * 1000)));
}

// Time to ask for the next code? (the current window has ended)
export function shouldRefresh(expiresAt: string, now: number): boolean {
  return now >= Date.parse(expiresAt);
}

// Would the desk refuse this code by now? The desk still accepts a code during the
// window AFTER its own, so a code is only useless 30 seconds after expiresAt
// (e.g. the phone was asleep). Then the card must not show it at all.
export function isStale(expiresAt: string, now: number): boolean {
  return now >= Date.parse(expiresAt) + WINDOW_SECONDS * 1000;
}

// The small live clock with seconds ("14:05:09"), in the gym's time zone.
// A screenshot shows a frozen clock, which the desk notices.
export function clockText(now: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Skopje',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(now);
}

// ---- Drawing ----

// Empty squares around the code. The QR standard asks for 4: cameras need them to
// find where the code starts.
export const QUIET_ZONE = 4;

// One SVG path for all dark squares of the QR grid. "size" = squares per side,
// isDark(row, col) = is that square dark? Each square becomes "M x y h1 v1 h-1 z"
// (move there, draw a 1×1 box), moved by the quiet zone.
export function qrPath(size: number, isDark: (row: number, col: number) => boolean): string {
  const parts: string[] = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (isDark(row, col)) parts.push(`M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`);
    }
  }
  return parts.join('');
}

// The size of the whole picture, quiet zone included (for the SVG viewBox)
export function qrViewSize(size: number): number {
  return size + 2 * QUIET_ZONE;
}

// ---- When there is no code ----

// Why there's no code, as a translation key: for the member's status (from /api/auth/me)
// or for the backend's 403 code (from /api/me/qr). null = a code can be shown.
export function qrBlockedKey(reason: MembershipStatus | string): string | null {
  const keys: Record<string, string> = {
    FROZEN: 'qr.blocked.QR_FROZEN',
    QR_FROZEN: 'qr.blocked.QR_FROZEN',
    EXPIRED: 'qr.blocked.QR_EXPIRED',
    QR_EXPIRED: 'qr.blocked.QR_EXPIRED',
    UPCOMING: 'qr.blocked.QR_UPCOMING',
    QR_UPCOMING: 'qr.blocked.QR_UPCOMING',
    NONE: 'qr.blocked.QR_NO_MEMBERSHIP',
    QR_NO_MEMBERSHIP: 'qr.blocked.QR_NO_MEMBERSHIP',
  };
  return keys[reason] ?? null; // ACTIVE, EXPIRING (or anything unknown): no message
}

// Does this status get a live code? (the backend checks it again)
export function hasQrCode(status: MembershipStatus): boolean {
  return status === 'ACTIVE' || status === 'EXPIRING';
}
