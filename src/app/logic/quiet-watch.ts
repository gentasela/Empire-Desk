// Pure rules for "Tell me when it's quiet" on /busy.
// No Angular, no browser, no clock: everything is passed in, so it's easy to test.
import { BusyAnswer, busyLevel } from './busy';

// The choices: watch for the next 1, 2 or 4 hours
export const WATCH_HOURS = [1, 2, 4] as const;
export type WatchHours = (typeof WATCH_HOURS)[number];

// Who a watch belongs to when nobody is logged in
export const GUEST = 'guest';

// A running watch: until when (ms, the phone's clock), the chosen hours (for the texts)
// and who started it (the account's email, or GUEST), so the next person on the same
// browser doesn't get it
export interface QuietWatch {
  until: number;
  hours: WatchHours;
  owner: string;
}

const HOUR_MS = 60 * 60 * 1000;

// When a watch started now ends: start + the chosen hours
export function watchEnd(start: number, hours: WatchHours): number {
  return start + hours * HOUR_MS;
}

// The owner id for whoever is using the app now (email = logged in, null = logged out).
// The email is unique per account, so it works as the account id.
export function watchOwner(email: string | null): string {
  return email ?? GUEST;
}

// Does this watch belong to whoever is using the app now? Same person → keep it.
// Someone else, a guest's watch after a login, or a member's watch after logout → no.
export function isOwnWatch(watch: QuietWatch, email: string | null): boolean {
  return watch.owner === watchOwner(email);
}

// Is the watch over? (exactly at the end time: yes)
export function hasExpired(watch: QuietWatch, now: number): boolean {
  return now >= watch.until;
}

// Tell the member now? Only when the gym is OPEN and the level is "Quiet" — the same rule
// (busyLevel) as the word on the page, so the threshold is written only once.
// Closed (e.g. 4 people inside at 22:30 is still "quiet") → keep waiting until it opens.
export function shouldNotify(
  now: Pick<BusyAnswer['now'], 'inside' | 'capacity' | 'open'>,
): boolean {
  return now.open && busyLevel(now.inside, now.capacity) === 'QUIET';
}

// A watch saved in localStorage, checked field by field (it can contain anything).
// null = nothing (valid) saved. A watch from an older app version has no owner:
// we can't know whose it is, so it's ignored.
export function readWatch(saved: string | null): QuietWatch | null {
  if (!saved) return null;
  try {
    const data = JSON.parse(saved) as Partial<QuietWatch>;
    const validHours = WATCH_HOURS.includes(data.hours as WatchHours);
    const validOwner = typeof data.owner === 'string' && data.owner !== '';
    if (typeof data.until !== 'number' || !Number.isFinite(data.until) || !validHours) return null;
    if (!validOwner) return null; // older version, or broken
    return { until: data.until, hours: data.hours as WatchHours, owner: data.owner as string };
  } catch {
    return null; // not JSON
  }
}

// How we can tell the member: by browser notification ('on'), not yet decided ('ask'),
// or only on the page because they said no ('blocked') or the browser can't ('unsupported').
export type NotifyMode = 'on' | 'ask' | 'blocked' | 'unsupported';

// supported = the browser has the Notification API; permission = Notification.permission
export function notifyMode(supported: boolean, permission: string | undefined): NotifyMode {
  if (!supported) return 'unsupported';
  if (permission === 'granted') return 'on';
  if (permission === 'denied') return 'blocked';
  return 'ask'; // "default": the browser will ask when the button is pressed
}

// "1 hour" / "2 hours" (separate keys: Macedonian says "1 час" but "2 часа")
export function hoursKey(hours: number): string {
  return hours === 1 ? 'busy.watch.hours.one' : 'busy.watch.hours.many';
}

// "No quiet moment in the last hour" / "… in the last 2 hours"
export function expiredKey(hours: number): string {
  return hours === 1 ? 'busy.watch.expired.one' : 'busy.watch.expired.many';
}
