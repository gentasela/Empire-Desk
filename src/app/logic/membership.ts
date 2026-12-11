// Pure DISPLAY rules for memberships: how to show what the backend sends.
// The status itself is always calculated by the backend; we never recalculate it here.
import { Language } from './language';

// A member's current membership status (from the backend)
export type MembershipStatus = 'NONE' | 'UPCOMING' | 'ACTIVE' | 'EXPIRING' | 'FROZEN' | 'EXPIRED';

// The plans the gym sells, shortest first: the order of the plan select and the stats chart.
// "as const" keeps the exact texts, so the type below is built from this one list.
export const MEMBERSHIP_PLANS = ['MONTH_1', 'MONTHS_3', 'MONTHS_6', 'MONTHS_12'] as const;
export type MembershipPlan = (typeof MEMBERSHIP_PLANS)[number]; // 'MONTH_1' | 'MONTHS_3' | ...

// One freeze (pause) of a membership, as the backend sends it
export interface MembershipFreeze {
  id: number;
  startDate: string; // first frozen day
  endDate: string | null; // last frozen day; null when cancelled before it started (0 days)
  days: number; // days that count (fewer than planned if ended early)
  plannedDays: number;
  endedEarly: boolean;
  status: 'UPCOMING' | 'RUNNING' | 'DONE'; // seen from today, by the backend
}

// One membership, as GET /api/members/{id}/memberships sends it
export interface Membership {
  id: number;
  memberId: number;
  plan: MembershipPlan;
  startDate: string; // "2026-12-01"
  endDate: string; // "2027-03-10": the end that counts (original end + frozen days)
  originalEndDate: string; // "2027-02-28": the end from the plan
  amountPaid: number; // whole denars (MKD)
  createdAt: string;
  status: Exclude<MembershipStatus, 'NONE'>; // one membership is never "NONE"
  daysLeft: number; // 0 on the last day and after it
  freezes: MembershipFreeze[]; // oldest first
}

// The color of a badge. The badge ALWAYS shows text too, never color alone.
export type BadgeTone = 'success' | 'warning' | 'danger' | 'gold' | 'frozen' | 'muted';

// Status → which color and which text (translation key) the badge gets
export function statusBadge(status: MembershipStatus): { tone: BadgeTone; labelKey: string } {
  const tones: Record<MembershipStatus, BadgeTone> = {
    ACTIVE: 'success', // green: all good
    EXPIRING: 'warning', // amber: pay soon
    EXPIRED: 'danger', // red: not paid
    UPCOMING: 'gold', // gold: paid, starts later
    FROZEN: 'frozen', // icy blue: paused
    NONE: 'muted', // grey: never had one
  };
  return { tone: tones[status], labelKey: `membership.status.${status}` };
}

// "Ends 28 Feb" or "Ended 28 Feb": which words go before the end date (null = no date to show)
export function endDateKey(status: MembershipStatus): string | null {
  if (status === 'NONE') return null; // no membership, no end date
  return status === 'EXPIRED' ? 'membership.ended' : 'membership.ends';
}

// "Last day today" / "1 day left" / "12 days left" (a translation key + its value).
// Separate keys for 1 and more, because Macedonian says "1 ден" but "12 дена".
export function daysLeftText(daysLeft: number): { key: string; count: number } {
  if (daysLeft <= 0) return { key: 'membership.daysLeft.lastDay', count: 0 };
  if (daysLeft === 1) return { key: 'membership.daysLeft.one', count: 1 };
  return { key: 'membership.daysLeft.many', count: daysLeft };
}

// Only active memberships have "days left" worth showing
export function showsDaysLeft(status: MembershipStatus): boolean {
  return status === 'ACTIVE' || status === 'EXPIRING';
}

// The history item that the member's end date belongs to, to show ITS days left
// (the backend counted them; we only look them up). null if there's none.
export function membershipEndingOn(
  history: readonly Membership[],
  endDate: string | null,
): Membership | null {
  return history.find((membership) => membership.endDate === endDate) ?? null;
}

// Month names in each language. We write them ourselves instead of asking the
// browser (Intl), because some browsers have no Albanian or Macedonian data and
// silently fall back to English ("February").
const MONTHS: Record<Language, readonly string[]> = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  sq: [
    'janar',
    'shkurt',
    'mars',
    'prill',
    'maj',
    'qershor',
    'korrik',
    'gusht',
    'shtator',
    'tetor',
    'nëntor',
    'dhjetor',
  ],
  mk: [
    'јануари',
    'февруари',
    'март',
    'април',
    'мај',
    'јуни',
    'јули',
    'август',
    'септември',
    'октомври',
    'ноември',
    'декември',
  ],
};

// "2027-02-28" → "28 February 2027" / "28 shkurt 2027" / "28 февруари 2027".
// Only text work, no Date object, so a time zone can never move the day.
export function formatDate(isoDate: string, language: Language): string {
  const [year, month, day] = isoDate.split('-').map(Number); // "2027-02-28" → 2027, 2, 28
  return `${day} ${MONTHS[language][month - 1]} ${year}`; // the list starts at 0 (January)
}

// Weekday names, Monday first (same order as getUTCDay() after "+ 6) % 7").
// Our own list for the same reason as the months: no Intl.
const WEEKDAY_NAMES: Record<Language, readonly string[]> = {
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  sq: ['e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë', 'e diel'],
  mk: ['понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота', 'недела'],
};

// A date field's value in words, under the field (Safari shows dates in the Mac's
// region format, e.g. 06/10/2027, which could be June or October):
// "2027-06-10" → "Thursday, 10 June 2027" / "E enjte, 10 qershor 2027" / "Четврток, 10 јуни 2027".
// null for an empty or impossible date ("2027-02-30"), so nothing is shown.
export function formatDateLong(isoDate: string, language: Language): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null; // empty or half typed
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day)); // UTC: no time zone can move the day
  // Date.UTC quietly turns 30 February into 2 March (and year 99 into 1999): refuse those
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1) return null;
  const weekday = WEEKDAY_NAMES[language][(date.getUTCDay() + 6) % 7]; // Sunday 0 → 6
  const text = `${weekday}, ${formatDate(isoDate, language)}`; // "e enjte, 10 qershor 2027"
  return text.charAt(0).toUpperCase() + text.slice(1); // it starts the line: capital letter
}

// A short month name for chart labels: the first 3 letters of our own list,
// 12 → "Dec" / "dhj" / "дек" (unique in all three languages)
export function shortMonthName(month: number, language: Language): string {
  return MONTHS[language][month - 1].slice(0, 3);
}

// "2026-12-01" → "December 2026" / "dhjetor 2026" / "декември 2026" (for "Member since")
export function formatMonthYear(isoDate: string, language: Language): string {
  const [year, month] = isoDate.split('-').map(Number);
  return `${MONTHS[language][month - 1]} ${year}`;
}

// How each language writes thousands: 15,000 / 15 000 / 15.000
// (\u00a0 is a space that never breaks the number onto two lines)
const THOUSANDS: Record<Language, string> = { en: ',', sq: '\u00a0', mk: '.' };

// 15000 → "15,000" / "15 000" / "15.000" (a whole number, written the way each language writes it)
export function groupThousands(amount: number, language: Language): string {
  const digits = String(amount); // "15000"
  let grouped = '';
  for (let i = 0; i < digits.length; i++) {
    const digitsLeft = digits.length - i; // how many digits are still to come, this one included
    if (i > 0 && digitsLeft % 3 === 0) grouped += THOUSANDS[language]; // a separator before every 3 digits from the end
    grouped += digits[i];
  }
  return grouped;
}

// 15000 → "15,000 MKD" / "15 000 MKD" / "15.000 MKD"
export function formatMkd(amount: number, language: Language): string {
  return `${groupThousands(amount, language)} MKD`;
}

// ---- Adding a membership ----

// All statuses a member can have, for checking what the backend sent
const MEMBERSHIP_STATUSES: readonly MembershipStatus[] = [
  'NONE',
  'UPCOMING',
  'ACTIVE',
  'EXPIRING',
  'FROZEN',
  'EXPIRED',
];

// Is this value one of the statuses? (never trust data blindly)
export function isMembershipStatus(value: unknown): value is MembershipStatus {
  return MEMBERSHIP_STATUSES.includes(value as MembershipStatus);
}

// Today's date AT THE GYM (Europe/Skopje) as "YYYY-MM-DD", the format of
// <input type="date">. Used as the default start date. With the gym's time zone,
// a laptop set to another zone still gets the right day.
export function todayInGym(now: Date): string {
  return dateInGym(now);
}

// The date AT THE GYM (Europe/Skopje) of any moment, as "YYYY-MM-DD".
// e.g. the backend's "2026-11-30T23:30:00Z" is already 1 December in Skopje.
export function dateInGym(moment: Date): string {
  // "en-US" only to get the numbers; the time zone decides which day it is
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Skopje',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(moment);
  const part = (type: string) => parts.find((p) => p.type === type)?.value; // e.g. "12"
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// The amount field is a TEXT field (no up/down arrows, the same in every browser), so we
// read the number ourselves. Spaces are allowed ("1 500" → 1500); otherwise only digits.
// null = empty or not a whole number (amountErrorKey says which).
export function parseAmount(text: string): number | null {
  const digits = text.replace(/\s/g, ''); // "1 500" → "1500"
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

// What's wrong with the amount text (a translation key), or null if it's fine
export function amountErrorKey(text: string): string | null {
  const digits = text.replace(/\s/g, '');
  if (!digits) return 'membership.add.errors.amountRequired';
  if (/^-\d/.test(digits)) return 'membership.add.errors.amountNegative'; // -500
  if (parseAmount(digits) === null) return 'membership.add.errors.amountWhole'; // 1500.5, 1.500, abc
  return null;
}

// Which message the form shows when saving fails, by HTTP status code
export function addMembershipErrorKey(status: number): string {
  if (status === 400) return 'membership.add.errors.invalid'; // the backend refused a field
  if (status === 404) return 'membership.add.errors.notFound'; // the member was deleted meanwhile
  if (status === 0) return 'login.errors.unreachable'; // no answer: same text as everywhere
  return 'login.errors.general';
}

// ---- Freezes ----

// Only a running membership can be frozen (the backend checks it again)
export function canFreeze(status: MembershipStatus): boolean {
  return status === 'ACTIVE' || status === 'EXPIRING';
}

// The button a freeze gets: "End freeze" while it runs, "Cancel freeze" before it
// starts, none when it's over (translation key, or null)
export function freezeActionKey(freeze: MembershipFreeze): string | null {
  if (freeze.status === 'RUNNING') return 'membership.freezes.end';
  if (freeze.status === 'UPCOMING') return 'membership.freezes.cancel';
  return null;
}

// "1 day" / "10 days" (separate keys: Macedonian says "1 ден" but "10 дена")
export function dayCountText(days: number): { key: string; count: number } {
  return { key: days === 1 ? 'membership.dayCount.one' : 'membership.dayCount.many', count: days };
}

// The original end date in "(was ...)": without the year when it's the same year as
// the new end ("was 28 February"), with the year when a freeze crossed New Year.
export function wasDate(originalEnd: string, newEnd: string, language: Language): string {
  const full = formatDate(originalEnd, language); // "28 February 2027"
  const sameYear = originalEnd.slice(0, 4) === newEnd.slice(0, 4); // "2027" === "2027"
  return sameYear ? full.slice(0, full.lastIndexOf(' ')) : full; // drop the " 2027"
}

// What's wrong with the typed freeze days (a translation key), or null if fine.
// Like the amount, the days box is a TEXT field (no up/down arrows), so we read it
// with parseAmount: only digits (spaces allowed), then check 1 to 60.
export function freezeDaysErrorKey(text: string): string | null {
  const digits = text.replace(/\s/g, ''); // " 10 " → "10"
  if (!digits) return 'membership.freeze.errors.daysRequired';
  if (/^-\d+$/.test(digits)) return 'membership.freeze.errors.daysRange'; // -5: below 1
  const days = parseAmount(digits); // null = not a whole number
  if (days === null) return 'membership.freeze.errors.daysWhole'; // 2.5, abc
  if (days < 1 || days > 60) return 'membership.freeze.errors.daysRange'; // 0, 61
  return null;
}

// The first frozen day must be a day the membership runs: from its start to its end
// (the end that counts, with earlier frozen days added), both included. The backend
// checks the same (FREEZE_NOT_ACTIVE); this gives a clear message before sending.
// "YYYY-MM-DD" texts compare like dates, so < and > are enough.
export function freezeStartErrorKey(
  startDate: string,
  membership: { startDate: string; endDate: string },
): string | null {
  if (!startDate) return 'membership.freeze.errors.startDateRequired';
  if (startDate < membership.startDate || startDate > membership.endDate) {
    return 'membership.freeze.errors.startOutside'; // e.g. June 2027 for a December end
  }
  return null;
}

// The reasons the backend can give for refusing a freeze (the "code" in its 400 answer)
const FREEZE_ERROR_CODES = ['FREEZE_OVERLAP', 'FREEZE_LATER_MEMBERSHIP', 'FREEZE_NOT_ACTIVE'];

// The "code" from an error answer's body, or null. The body can be anything
// (empty, text, JSON without a code), so we check every step.
export function errorCode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const code = (body as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

// Which message the freeze form shows when saving fails.
// A 400 with a known code gets the exact reason; without one, a general text.
export function freezeErrorKey(status: number, code: string | null = null): string {
  if (status === 400 && code !== null && FREEZE_ERROR_CODES.includes(code)) {
    return `membership.freeze.errors.${code}`; // e.g. "...errors.FREEZE_OVERLAP"
  }
  if (status === 400) return 'membership.freeze.errors.notAllowed';
  if (status === 404) return 'membership.freeze.errors.notFound';
  if (status === 0) return 'login.errors.unreachable';
  return 'login.errors.general';
}
