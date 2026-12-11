// Pure rules for the day pass at the front desk: ONE paid visit for someone without a
// running membership (a member, or a guest who isn't a member). No Angular, easy to test.
import { alreadyCheckedInText, DeskResult } from './checkin';
import { amountErrorKey, MembershipStatus, parseAmount } from './membership';
import { initials } from './members';

// Who the day pass is for: a guest (the default: most day passes are for visitors) or a member
export type DayPassWho = 'guest' | 'member';

// What the form holds
export interface DayPassForm {
  who: DayPassWho;
  memberId: number | null; // the chosen member (only counts for "member")
  guestName: string; // as typed; optional (only counts for "guest")
  amountPaid: string; // as typed (a text field), e.g. "250"
}

// The parts of the form that can be wrong
export type DayPassField = 'member' | 'guestName' | 'amountPaid';

// The same limit as the backend
export const GUEST_NAME_MAX = 100;

// Every wrong part with its message key. An empty object = the form can be sent.
export function dayPassErrors(form: DayPassForm): Partial<Record<DayPassField, string>> {
  const errors: Partial<Record<DayPassField, string>> = {};
  if (form.who === 'member' && form.memberId === null)
    errors.member = 'dayPass.errors.chooseMember';
  if (form.who === 'guest' && form.guestName.trim().length > GUEST_NAME_MAX) {
    errors.guestName = 'dayPass.errors.nameLong';
  }
  const amount = amountErrorKey(form.amountPaid); // same rule as every amount field
  if (amount) errors.amountPaid = amount;
  return errors;
}

// May this member buy a day pass? The backend's rule: not with a running membership
// (ACTIVE or EXPIRING): they can simply check in. Frozen, upcoming, expired, none: yes.
export function canBuyDayPass(status: MembershipStatus): boolean {
  return status !== 'ACTIVE' && status !== 'EXPIRING';
}

// What POST /api/day-passes gets
export interface DayPassRequest {
  memberId: number | null; // null = a guest
  guestName: string | null; // only for a guest; null when not given
  amountPaid: number; // whole denars
}

// The request from a form WITHOUT errors: only the part that belongs to the chosen "who"
export function dayPassRequest(form: DayPassForm): DayPassRequest {
  const name = form.guestName.trim();
  const guest = form.who === 'guest';
  return {
    memberId: guest ? null : form.memberId,
    guestName: guest && name ? name : null,
    amountPaid: parseAmount(form.amountPaid) ?? 0,
  };
}

// What the backend answers: the day pass is sold and the visit is saved
export interface DayPassAnswer {
  checkInId: number;
  memberId: number | null; // null = a guest
  fullName: string | null; // the member's or guest's name; null = a guest without a name
  amountPaid: number;
  checkedInAt: string;
}

// ---- When selling fails ----

// A message for the form: a translation key and its values (e.g. the time)
export interface DayPassFailure {
  key: string;
  params: Record<string, string>;
}

// The message when selling fails, from the HTTP status (0 = no answer) and the error body.
// forGuest: a guest has no member, so a "member" message (not found, already checked in,
// has a membership) can never be right for them: they get the general message instead.
export function dayPassFailure(status: number, body: unknown, forGuest: boolean): DayPassFailure {
  const fields = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const code = typeof fields['code'] === 'string' ? fields['code'] : null;

  if (status === 0) return { key: 'login.errors.unreachable', params: {} }; // offline or server down
  if (status === 403) return { key: 'dayPass.errors.forbidden', params: {} }; // this login may not sell
  if (status === 400) return { key: 'dayPass.errors.invalid', params: {} }; // the backend refused a field

  if (!forGuest) {
    // Only for a member: the same rules as a check-in
    if (status === 409 && code === 'ALREADY_CHECKED_IN') {
      return alreadyCheckedInText(body); // "Already checked in at 18:05" (+ "(day pass)")
    }
    if (status === 409 && code === 'MEMBERSHIP_RUNNING') {
      return { key: 'desk.result.MEMBERSHIP_RUNNING', params: {} }; // check them in instead
    }
    if (status === 404) return { key: 'desk.result.notFound', params: {} }; // deleted meanwhile
  }
  return { key: 'dayPass.errors.general', params: {} }; // "Couldn't sell the day pass"
}

// ---- A guest's name that may belong to a member ----

// A name for comparing: lower case, without accents (ë → e, ç → c), single spaces.
// "  Albána  JASHARI " → "albana jashari"
export function comparableName(text: string): string {
  return text
    .normalize('NFD') // "ë" becomes "e" + a separate accent mark…
    .replace(/[\u0300-\u036f]/g, '') // …and the accent marks are removed
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

// What to search for (the backend search finds names CONTAINING the text, but it does see
// accents): the first 3 letters of each word, so "Arber" also finds "Arbër". Words shorter than
// 2 letters are skipped (too many matches). At most 3 searches, no repeats.
export function guestNameSearches(guestName: string): string[] {
  const words = guestName
    .trim()
    .split(/\s+/)
    .filter((word) => word.length >= 2);
  const starts = words.map((word) => word.slice(0, 3).toLowerCase());
  return [...new Set(starts)].slice(0, 3);
}

// The members whose name fits the typed guest name: every typed word is the START of a word
// in the member's name, ignoring case and accents. So "Albana Jashari", "albana jasha" and
// "Albana" all fit "Albana Jashari"; "Ana" does not fit "Albana". Each member once.
export function membersNamed<T extends { id: number; fullName: string }>(
  guestName: string,
  members: readonly T[],
): T[] {
  const typed = comparableName(guestName)
    .split(' ')
    .filter((word) => word.length >= 2);
  if (typed.length === 0) return []; // nothing (or only single letters) typed
  const found = new Map<number, T>(); // by id: the searches can find the same member twice
  for (const member of members) {
    const words = comparableName(member.fullName).split(' ');
    if (typed.every((part) => words.some((word) => word.startsWith(part)))) {
      found.set(member.id, member);
    }
  }
  return [...found.values()];
}

// Green "Day pass · checked in" for the big result and the "Last check-ins" list
export function dayPassResult(answer: DayPassAnswer): DeskResult {
  const name = answer.fullName?.trim() || null;
  return {
    tone: 'success',
    messageKey: 'desk.result.dayPass',
    listKey: 'desk.recent.dayPass',
    params: name ? { name } : {},
    fullName: name, // null: the page writes "Guest"
    initials: name ? initials(name) : null,
    status: null, // a day pass is not a membership
    daysLeft: null,
    dayPass: true,
  };
}
