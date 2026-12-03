// Pure rules for "Tell me when it's quiet" on /busy.
// No Angular, no browser, no clock: everything is passed in, so it's easy to test.
import { BusyAnswer, busyLevel } from './busy';

// The choices: watch for the next 1, 2 or 4 hours
export const WATCH_HOURS = [1, 2, 4] as const;
export type WatchHours = (typeof WATCH_HOURS)[number];

// A running watch: until when (ms, the phone's clock) and the chosen hours (for the texts)
export interface QuietWatch {
  until: number;
  hours: WatchHours;
}

const HOUR_MS = 60 * 60 * 1000;

// When a watch started now ends: start + the chosen hours
export function watchEnd(start: number, hours: WatchHours): number {
  return start + hours * HOUR_MS;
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
// null = nothing (valid) saved.
export function readWatch(saved: string | null): QuietWatch | null {
  if (!saved) return null;
  try {
    const data = JSON.parse(saved) as Partial<QuietWatch>;
    const validHours = WATCH_HOURS.includes(data.hours as WatchHours);
    if (typeof data.until !== 'number' || !Number.isFinite(data.until) || !validHours) return null;
    return { until: data.until, hours: data.hours as WatchHours };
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
