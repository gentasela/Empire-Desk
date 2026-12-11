// Pure rules for the front desk scanner on /desk.
// No Angular, no camera, no HTTP: everything is passed in, so it's easy to test.
import { daysLeftText, isMembershipStatus, MembershipStatus } from './membership';
import { initials } from './members';

// ---- When to send a scanned code ----

// The camera sees the same QR many times a second. A code that was seen less than
// this long ago is ignored, so one member = one request (and no amber "already checked in").
export const IGNORE_SAME_CODE_MS = 5000;

// How long the big result stays on the screen before scanning again
export const RESULT_MS = 3000;

// What the desk remembers between two camera frames
export interface ScanMemory {
  busy: boolean; // a request is running OR a result is on the screen
  lastCode: string | null; // the last code we sent
  lastSeenAt: number; // when the camera last saw that code (ms)
}

// At the start: nothing sent, nothing running
export const EMPTY_SCAN_MEMORY: ScanMemory = { busy: false, lastCode: null, lastSeenAt: 0 };

// The camera found a code. Send it? Always returns the new memory too (the old one is never changed).
export function decideScan(
  memory: ScanMemory,
  code: string,
  now: number,
): { send: boolean; memory: ScanMemory } {
  const sameCode = code === memory.lastCode;

  // Still the same code (e.g. the member holds the phone there): remember we saw it again,
  // so the "ignore" time starts over and it isn't sent when the result disappears
  if (sameCode && (memory.busy || now - memory.lastSeenAt < IGNORE_SAME_CODE_MS)) {
    return { send: false, memory: { ...memory, lastSeenAt: now } };
  }

  // Another code while busy: never two requests at once. Not remembered,
  // so it is sent as soon as the desk is free and the camera sees it again.
  if (memory.busy) return { send: false, memory };

  // A new code (or the same one much later): send it, the desk is busy now
  return { send: true, memory: { busy: true, lastCode: code, lastSeenAt: now } };
}

// The "Check in" button (no QR): allowed only when nothing else is running
export function decideManual(memory: ScanMemory): { send: boolean; memory: ScanMemory } {
  if (memory.busy) return { send: false, memory };
  return { send: true, memory: { ...memory, busy: true } };
}

// The result went away: ready for the next member
export function finishScan(memory: ScanMemory): ScanMemory {
  return { ...memory, busy: false };
}

// ---- What the result screen shows ----

// A successful check-in, as POST /api/checkins answers it
export interface CheckInAnswer {
  checkInId: number;
  memberId: number;
  fullName: string;
  initials: string;
  membershipStatus: MembershipStatus; // ACTIVE or EXPIRING
  endDate: string | null;
  daysLeft: number;
  checkedInAt: string;
}

// green = welcome, amber = already in, red = refused
export type ResultTone = 'success' | 'warning' | 'danger';

// Everything the big result (and the "Last check-ins" list) needs
export interface DeskResult {
  tone: ResultTone;
  messageKey: string; // the big headline (translation key)
  listKey: string; // shorter text for the "Last check-ins" list
  params: Record<string, string>; // values for the texts, e.g. { name, time }
  fullName: string | null; // null when we don't know who it is (bad QR)
  initials: string | null;
  status: MembershipStatus | null; // only for green
  daysLeft: { key: string; count: number } | null; // only for green
  dayPass: boolean; // a day pass was sold: the name goes under the headline, "Guest" if none
}

// The reasons the backend can give for refusing a check-in (its "code")
const REFUSAL_CODES = [
  'QR_EXPIRED',
  'QR_INVALID',
  'ACCOUNT_NOT_APPROVED',
  'MEMBERSHIP_FROZEN',
  'MEMBERSHIP_EXPIRED',
  'MEMBERSHIP_UPCOMING',
  'NO_MEMBERSHIP',
];

// Green: "Welcome, <name>" with status and days left
export function successResult(answer: CheckInAnswer): DeskResult {
  return {
    tone: 'success',
    messageKey: 'desk.result.welcome',
    listKey: 'desk.recent.checkedIn',
    params: { name: answer.fullName },
    fullName: answer.fullName,
    initials: answer.initials,
    status: isMembershipStatus(answer.membershipStatus) ? answer.membershipStatus : null,
    daysLeft: daysLeftText(answer.daysLeft),
    dayPass: false,
  };
}

// Amber or red, from the error answer. status = HTTP status (0 = no answer at all),
// body = whatever the backend sent (checked step by step, never trusted blindly).
export function refusalResult(status: number, body: unknown): DeskResult {
  const details = readDetails(body); // name and earlier check-in time, if sent
  const code = readCode(body);
  const name = details.fullName;
  const base = {
    tone: 'danger' as ResultTone,
    params: name ? { name } : ({} as Record<string, string>),
    fullName: name,
    initials: name ? initials(name) : null,
    status: null,
    daysLeft: null,
    dayPass: false,
  };

  // 409: the member is already inside → amber, with the time of the first check-in
  if (status === 409 && code === 'ALREADY_CHECKED_IN') {
    const already = alreadyCheckedInText(body);
    return {
      ...base,
      tone: 'warning',
      messageKey: already.key,
      listKey: already.key,
      params: { ...base.params, ...already.params },
    };
  }

  // 400 / 403 with a known reason: translate exactly that reason
  if (code !== null && REFUSAL_CODES.includes(code)) {
    const key = `desk.result.${code}`; // e.g. "desk.result.MEMBERSHIP_FROZEN"
    return { ...base, messageKey: key, listKey: key };
  }

  // Anything else: the same general texts as the rest of the app
  const key =
    status === 404
      ? 'desk.result.notFound' // manual check-in of a member that was deleted
      : status === 0
        ? 'login.errors.unreachable' // no answer: offline or server down
        : 'login.errors.general';
  return { ...base, messageKey: key, listKey: key };
}

// The text for a 409 ALREADY_CHECKED_IN: "Already checked in at 11:39", with "(day pass)" when
// that visit was a day pass (then the person has no membership: "No membership" would confuse).
// Also used by the day pass form.
export function alreadyCheckedInText(body: unknown): { key: string; params: { time: string } } {
  const details = readDetails(body);
  const time = details.checkedInAt ? timeInGym(details.checkedInAt) : '';
  if (!time) return { key: 'desk.result.alreadyNoTime', params: { time } };
  const key = details.dayPass ? 'desk.result.alreadyDayPass' : 'desk.result.ALREADY_CHECKED_IN';
  return { key, params: { time } };
}

// The "code" from an error body, or null
function readCode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const code = (body as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

// The "details" of a refusal: who it was and (for 409) when they checked in, and whether
// that was a day pass. Every field is checked, missing ones become null (or false).
function readDetails(body: unknown): {
  fullName: string | null;
  checkedInAt: string | null;
  dayPass: boolean;
} {
  const details =
    typeof body === 'object' && body !== null ? (body as { details?: unknown }).details : null;
  if (typeof details !== 'object' || details === null) {
    return { fullName: null, checkedInAt: null, dayPass: false };
  }
  const { fullName, checkedInAt, dayPass } = details as Record<string, unknown>;
  return {
    fullName: typeof fullName === 'string' && fullName.trim() ? fullName : null,
    checkedInAt: typeof checkedInAt === 'string' ? checkedInAt : null,
    dayPass: dayPass === true,
  };
}

// "2026-12-02T17:05:00Z" → "18:05" in the gym's time zone (Skopje), 24-hour clock.
// "" when the text isn't a real time.
export function timeInGym(moment: string | number): string {
  const ms = typeof moment === 'number' ? moment : Date.parse(moment);
  if (Number.isNaN(ms)) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Skopje',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(ms);
}

// ---- "Last check-ins" list ----

// How many results the list keeps (only this session, nothing is saved)
export const RECENT_MAX = 12;

// One line in the list: the result plus when it happened
export interface RecentEntry {
  id: number; // for @for track
  time: string; // "18:05"
  result: DeskResult;
}

// A new list with the newest entry first, never longer than RECENT_MAX
export function addRecent(list: readonly RecentEntry[], entry: RecentEntry): RecentEntry[] {
  return [entry, ...list].slice(0, RECENT_MAX);
}

// ---- Camera problems ----

// Which message the scanner shows when the camera can't start
export type CameraProblem = 'denied' | 'no-camera' | 'error';

// The browser tells what went wrong with an error name (a DOMException):
// - NotAllowedError / SecurityError: the user (or a setting) said no
// - NotFoundError / OverconstrainedError: there is no camera that fits
// - anything else (e.g. NotReadableError: another app uses the camera): general error
export function cameraProblem(error: unknown): CameraProblem {
  const name =
    typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : null;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-camera';
  return 'error';
}

// ---- The member's side: "✓ Checked in" on the QR card ----

// The member's newest check-in, as GET /api/me/checkins/latest answers it
export interface LatestCheckIn {
  checkedInAt: string; // e.g. "2026-12-02T17:05:00Z"
  method: 'QR' | 'MANUAL';
  // checkedInAt + the backend's double-scan gap (2 hours): until then the member is "in".
  // The 2 hours are written only once, in the backend; optional for an older backend.
  canCheckInAgainAt?: string;
}

// Only a check-in from the last 2 minutes is "just now" (an old one is not celebrated)
export const NEW_CHECKIN_MAX_AGE_MS = 2 * 60 * 1000;

// Show "✓ Checked in"? Only for a check-in that is
// - newer than the last one we saw (or than the moment the card first showed a code), and
// - from the last 2 minutes (e.g. the tab was hidden for an hour: no old surprise).
// lastSeen and now are on the SERVER's clock (the card corrects the phone's clock).
export function isNewCheckIn(checkedInAt: string, lastSeen: number, now: number): boolean {
  const at = Date.parse(checkedInAt);
  if (Number.isNaN(at)) return false; // not a real time: never show it
  return at > lastSeen && now - at <= NEW_CHECKIN_MAX_AGE_MS;
}

// What the QR card shows:
// - 'celebrate': the green "✓ Checked in" right after a new check-in (for 5 seconds)
// - 'in': the calm "You're in" until the member could check in again (2 hours)
// - 'qr': the normal live code (also when the member pressed "Show my code")
export type CardView = 'celebrate' | 'in' | 'qr';

export function cardView(options: {
  celebrating: boolean; // the green overlay is on right now
  latest: LatestCheckIn | null; // the newest check-in (null = none yet)
  now: number; // the server's "now" (ms)
  showCode: boolean; // the member pressed "Show my code"
}): CardView {
  if (options.celebrating) return 'celebrate';
  if (options.showCode) return 'qr';
  const until = Date.parse(options.latest?.canCheckInAgainAt ?? ''); // NaN when missing
  return !Number.isNaN(until) && options.now < until ? 'in' : 'qr'; // after 2 hours: the QR again
}
