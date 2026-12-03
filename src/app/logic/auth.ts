// Pure login rules: no Angular, no browser, so they're easy to test.

// The three kinds of users the backend knows
export type Role = 'OWNER' | 'DESK' | 'MEMBER';

// All roles, for checking a value
export const ROLES: readonly Role[] = ['OWNER', 'DESK', 'MEMBER'];

// Is this value one of our roles? (e.g. something read from localStorage)
export function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

// Whether the account may be used. PENDING = signed up, waiting for the owner's approval.
// (REJECTED accounts can't log in, but the type lists it because the backend knows it.)
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'REJECTED';

export const ACCOUNT_STATUSES: readonly AccountStatus[] = ['PENDING', 'ACTIVE', 'REJECTED'];

// Is this value one of the statuses? (e.g. something read from localStorage)
export function isAccountStatus(value: unknown): value is AccountStatus {
  return ACCOUNT_STATUSES.includes(value as AccountStatus);
}

// Everything we remember about a logged-in user
export interface Session {
  token: string; // the JWT the backend gave us, sent with every API call
  expiresAt: string; // when the token stops working, e.g. "2026-12-01T22:00:00Z"
  email: string;
  role: Role;
  status: AccountStatus;
}

// Is the token expired at this moment? (now = milliseconds, like Date.now())
// A date we can't read counts as expired: better to log in again than to trust it.
export function isTokenExpired(expiresAt: string, now: number): boolean {
  const end = Date.parse(expiresAt); // ISO text → milliseconds, or NaN if invalid
  return Number.isNaN(end) || end <= now;
}

// The page each role starts on after logging in
export function startPageForRole(role: Role): string {
  switch (role) {
    case 'OWNER':
      return '/members';
    case 'DESK':
      return '/desk';
    case 'MEMBER':
      return '/me';
  }
}

// Which roles may open which protected page. ONE list, used by the
// route guards (app.routes.ts) and by the header (to hide links).
// Pages not in this list (landing, /login, /busy) are public.
export const PAGE_ROLES: Record<
  'members' | 'desk' | 'stats' | 'reminders' | 'me',
  readonly Role[]
> = {
  members: ['OWNER', 'DESK'], // also /members/:id
  desk: ['OWNER', 'DESK'],
  stats: ['OWNER'],
  reminders: ['OWNER'], // WhatsApp / email renewal reminders
  me: ['MEMBER'],
};

// May this user open a page for these roles? Where to send them if not?
// role = null when logged out. Returns null = "yes, open it", or an address.
export function redirectFor(role: Role | null, allowed: readonly Role[]): string | null {
  if (role === null) return '/login'; // not logged in
  if (allowed.includes(role)) return null; // allowed
  return startPageForRole(role); // wrong role: back to their own start page
}

// Which message the login page shows for a failed login, by HTTP status code.
// (We check the code, not the message: some error answers have an empty body.)
export function loginErrorKey(status: number): string {
  if (status === 401) return 'login.errors.wrongCredentials'; // wrong email or password
  if (status === 403) return 'login.errors.rejected'; // right password, but the owner rejected the account
  if (status === 0) return 'login.errors.unreachable'; // no answer at all: server down or offline
  return 'login.errors.general'; // anything else (500, etc.)
}

// Turn the text saved in localStorage back into a session.
// Returns null if nothing was saved, the text is broken, or the token is expired.
export function readSavedSession(saved: string | null, now: number): Session | null {
  if (!saved) return null; // nothing saved

  let data: Partial<Session>;
  try {
    data = JSON.parse(saved); // text → object
  } catch {
    return null; // not valid JSON (someone edited it, or an old format)
  }

  // Check every field: localStorage can contain anything
  const valid =
    typeof data === 'object' &&
    data !== null &&
    typeof data.token === 'string' &&
    typeof data.expiresAt === 'string' &&
    typeof data.email === 'string' &&
    isRole(data.role) &&
    isAccountStatus(data.status); // sessions saved before statuses existed are thrown away
  if (!valid) return null;

  const session = data as Session; // all fields checked above
  return isTokenExpired(session.expiresAt, now) ? null : session; // ignore an expired token
}
