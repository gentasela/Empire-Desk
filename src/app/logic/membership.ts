// Pure DISPLAY rules for memberships: how to show what the backend sends.
// The status itself is always calculated by the backend; we never recalculate it here.
import { Language } from './language';

// A member's current membership status (from the backend)
export type MembershipStatus = 'NONE' | 'UPCOMING' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED';

// The three plans the gym sells
export type MembershipPlan = 'MONTH_1' | 'MONTHS_3' | 'MONTHS_12';

// One membership, as GET /api/members/{id}/memberships sends it
export interface Membership {
  id: number;
  memberId: number;
  plan: MembershipPlan;
  startDate: string; // "2026-12-01"
  endDate: string; // "2027-02-28"
  amountPaid: number; // whole denars (MKD)
  createdAt: string;
  status: Exclude<MembershipStatus, 'NONE'>; // one membership is never "NONE"
  daysLeft: number; // 0 on the last day and after it
}

// The color of a badge. The badge ALWAYS shows text too, never color alone.
export type BadgeTone = 'success' | 'warning' | 'danger' | 'gold' | 'muted';

// Status → which color and which text (translation key) the badge gets
export function statusBadge(status: MembershipStatus): { tone: BadgeTone; labelKey: string } {
  const tones: Record<MembershipStatus, BadgeTone> = {
    ACTIVE: 'success', // green: all good
    EXPIRING: 'warning', // amber: pay soon
    EXPIRED: 'danger', // red: not paid
    UPCOMING: 'gold', // gold: paid, starts later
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

// How each language writes thousands: 15,000 / 15 000 / 15.000
// (\u00a0 is a space that never breaks the number onto two lines)
const THOUSANDS: Record<Language, string> = { en: ',', sq: '\u00a0', mk: '.' };

// 15000 → "15,000 MKD" / "15 000 MKD" / "15.000 MKD"
export function formatMkd(amount: number, language: Language): string {
  const digits = String(amount); // "15000"
  let grouped = '';
  for (let i = 0; i < digits.length; i++) {
    const digitsLeft = digits.length - i; // how many digits are still to come, this one included
    if (i > 0 && digitsLeft % 3 === 0) grouped += THOUSANDS[language]; // a separator before every 3 digits from the end
    grouped += digits[i];
  }
  return `${grouped} MKD`;
}

// ---- Adding a membership ----

// All statuses a member can have, for checking what the backend sent
const MEMBERSHIP_STATUSES: readonly MembershipStatus[] = [
  'NONE',
  'UPCOMING',
  'ACTIVE',
  'EXPIRING',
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
  // "en-US" only to get the numbers; the time zone decides which day it is
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Skopje',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value; // e.g. "12"
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// What's wrong with the amount (a translation key), or null if it's fine.
// A number field gives null when empty (or when the text isn't a number).
export function amountErrorKey(amount: number | null): string | null {
  if (amount === null) return 'membership.add.errors.amountRequired';
  if (amount < 0) return 'membership.add.errors.amountNegative';
  if (!Number.isInteger(amount)) return 'membership.add.errors.amountWhole'; // 1500.5
  return null;
}

// Which message the form shows when saving fails, by HTTP status code
export function addMembershipErrorKey(status: number): string {
  if (status === 400) return 'membership.add.errors.invalid'; // the backend refused a field
  if (status === 404) return 'membership.add.errors.notFound'; // the member was deleted meanwhile
  if (status === 0) return 'login.errors.unreachable'; // no answer: same text as everywhere
  return 'login.errors.general';
}
