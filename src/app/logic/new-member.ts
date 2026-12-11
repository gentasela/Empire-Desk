// Pure rules for "New member" (a walk-in added at the desk): no Angular, easy to test.
import { amountErrorKey, MembershipPlan, parseAmount } from './membership';
import { formatPhone } from './members';
import { normalizePhone } from './signup';

// ---- Phone ----

// Turn what people type into the one form the backend stores: +389 and 8 digits.
//   "+389 70 123 456" → "+38970123456"   (spaces and dashes go, see normalizePhone)
//   "070 123 456"     → "+38970123456"   (the 0 at the start becomes +389)
//   "00389 70 123 456"→ "+38970123456"   (00 = + when calling abroad)
// Anything else is returned without spaces, and isMacedonianPhone() says it's wrong.
export function normalizeMkPhone(text: string): string {
  const phone = normalizePhone(text.trim());
  if (phone.startsWith('00389')) return '+389' + phone.slice(5);
  if (phone.startsWith('389')) return '+' + phone; // the + was forgotten
  if (/^0\d{8}$/.test(phone)) return '+389' + phone.slice(1); // local: 070 123 456
  return phone;
}

// The backend's rule: +389 then exactly 8 digits (e.g. +38970123456)
export function isMacedonianPhone(phone: string): boolean {
  return /^\+389\d{8}$/.test(phone);
}

// ---- The form ----

// What the form holds (the amount and membership fields only count when withMembership)
export interface NewMemberForm {
  fullName: string;
  phone: string; // as typed; '' = no phone
  email: string; // as typed; '' = no email
  withMembership: boolean; // "Add the first membership now"
  plan: MembershipPlan;
  startDate: string; // "YYYY-MM-DD"
  amountPaid: string; // as typed (a text field), e.g. "1500" or "1 500"
}

// The fields that can be wrong
export type NewMemberField = 'fullName' | 'phone' | 'email' | 'startDate' | 'amountPaid';

// A simple email check (the backend checks it again): something@something.something, no spaces
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Every wrong field with its message key. An empty object = the form can be sent.
export function newMemberErrors(form: NewMemberForm): Partial<Record<NewMemberField, string>> {
  const errors: Partial<Record<NewMemberField, string>> = {};
  const name = form.fullName.trim();
  if (!name) errors.fullName = 'newMember.errors.nameRequired';
  else if (name.length > 100) errors.fullName = 'newMember.errors.nameLong';

  if (form.phone.trim() && !isMacedonianPhone(normalizeMkPhone(form.phone))) {
    errors.phone = 'newMember.errors.phoneInvalid';
  }
  if (form.email.trim() && !EMAIL.test(form.email.trim())) {
    errors.email = 'newMember.errors.emailInvalid';
  }

  // The membership fields only matter when a membership is added
  if (form.withMembership) {
    if (!form.startDate) errors.startDate = 'membership.add.errors.startDateRequired';
    const amount = amountErrorKey(form.amountPaid); // same rule as "Add membership"
    if (amount) errors.amountPaid = amount;
  }
  return errors;
}

// What POST /api/members gets
export interface NewMemberRequest {
  fullName: string;
  phoneNumber: string | null;
  email: string | null;
  firstMembership: { plan: MembershipPlan; startDate: string; amountPaid: number } | null;
  allowSharedPhone: boolean; // true = "Add anyway" after the phone warning (a family's phone)
}

// The request from a form WITHOUT errors: trimmed, phone in +389 form, empty → null.
// allowSharedPhone: the desk pressed "Add anyway" (the same phone is already saved).
export function newMemberRequest(form: NewMemberForm, allowSharedPhone = false): NewMemberRequest {
  const phone = form.phone.trim();
  const email = form.email.trim();
  return {
    fullName: form.fullName.trim(),
    phoneNumber: phone ? normalizeMkPhone(phone) : null,
    email: email ? email.toLowerCase() : null,
    firstMembership: form.withMembership
      ? {
          plan: form.plan,
          startDate: form.startDate,
          amountPaid: parseAmount(form.amountPaid) ?? 0,
        }
      : null,
    allowSharedPhone,
  };
}

// ---- Editing a member (the same form, without the membership part) ----

// The member's details as the edit form starts: phone spaced out, missing values = ''
export function detailsFormValues(member: {
  fullName: string;
  phoneNumber: string | null;
  email: string | null;
}): Pick<NewMemberForm, 'fullName' | 'phone' | 'email'> {
  return {
    fullName: member.fullName,
    phone: member.phoneNumber ? formatPhone(member.phoneNumber) : '', // "+389 70 000 012"
    email: member.email ?? '',
  };
}

// What PUT /api/members/{id} gets: all three details (a full replace)
export interface EditMemberRequest {
  fullName: string;
  phoneNumber: string | null;
  email: string | null;
  allowSharedPhone: boolean; // true = "Save anyway" after the phone warning
}

// The request from an edit form WITHOUT errors: the same cleaning as "New member"
export function editMemberRequest(
  form: NewMemberForm,
  allowSharedPhone = false,
): EditMemberRequest {
  const { fullName, phoneNumber, email } = newMemberRequest(form); // reuse: trim, +389, lowercase
  return { fullName, phoneNumber, email, allowSharedPhone };
}

// ---- When saving fails ----

// "This person may already be a member": the code and the existing member (null = no page).
// Same phone: a warning ("Add anyway" is possible). Same email: always refused.
export interface Duplicate {
  code: 'MEMBER_PHONE_EXISTS' | 'MEMBER_EMAIL_EXISTS';
  memberId: number | null;
}

// Read a 409 answer's body: a known duplicate code, or null (then it's a normal error)
export function duplicateOf(status: number, body: unknown): Duplicate | null {
  if (status !== 409 || typeof body !== 'object' || body === null) return null;
  const { code, details } = body as { code?: unknown; details?: { memberId?: unknown } };
  if (code !== 'MEMBER_PHONE_EXISTS' && code !== 'MEMBER_EMAIL_EXISTS') return null;
  const id = details?.memberId;
  return { code, memberId: typeof id === 'number' ? id : null };
}

// May the desk add the person anyway? Only for a shared phone (families), never a shared email.
export function canAddAnyway(duplicate: Duplicate): boolean {
  return duplicate.code === 'MEMBER_PHONE_EXISTS';
}

// The message for any other failure, by HTTP status code (and the 409 answer's code).
// MEMBER_EMAIL_LOCKED: the member logs in with this email, so it can't change (editing only).
export function newMemberErrorKey(status: number, body?: unknown): string {
  const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : null;
  if (status === 409 && code === 'MEMBER_EMAIL_LOCKED') return 'editMember.emailLocked';
  if (status === 400) return 'newMember.errors.invalid'; // the backend refused a field
  if (status === 403) return 'newMember.errors.forbidden'; // this login may not add members
  if (status === 0) return 'login.errors.unreachable'; // no answer: same text as everywhere
  return 'login.errors.general';
}
