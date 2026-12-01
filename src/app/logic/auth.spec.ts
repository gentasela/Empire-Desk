import {
  isRole,
  isTokenExpired,
  loginErrorKey,
  PAGE_ROLES,
  readSavedSession,
  redirectFor,
  Session,
  startPageForRole,
} from './auth';

// A fixed "now" so the tests never depend on the real clock
const NOW = Date.parse('2026-12-01T12:00:00Z');

describe('isTokenExpired', () => {
  it('is not expired before the end time', () => {
    expect(isTokenExpired('2026-12-01T12:00:01Z', NOW)).toBe(false);
  });

  it('is expired exactly at the end time and after it', () => {
    expect(isTokenExpired('2026-12-01T12:00:00Z', NOW)).toBe(true);
    expect(isTokenExpired('2026-12-01T11:59:59Z', NOW)).toBe(true);
  });

  it('treats a date it cannot read as expired', () => {
    expect(isTokenExpired('not a date', NOW)).toBe(true);
    expect(isTokenExpired('', NOW)).toBe(true);
  });
});

describe('startPageForRole', () => {
  it('sends each role to its own start page', () => {
    expect(startPageForRole('OWNER')).toBe('/members');
    expect(startPageForRole('DESK')).toBe('/desk');
    expect(startPageForRole('MEMBER')).toBe('/me');
  });
});

describe('redirectFor', () => {
  it('sends a logged-out user to /login', () => {
    expect(redirectFor(null, PAGE_ROLES.stats)).toBe('/login');
  });

  it('lets an allowed role in (null = no redirect)', () => {
    expect(redirectFor('OWNER', PAGE_ROLES.stats)).toBeNull();
    expect(redirectFor('DESK', PAGE_ROLES.members)).toBeNull();
    expect(redirectFor('MEMBER', PAGE_ROLES.me)).toBeNull();
  });

  it('sends a wrong role back to its own start page', () => {
    expect(redirectFor('DESK', PAGE_ROLES.stats)).toBe('/desk');
    expect(redirectFor('MEMBER', PAGE_ROLES.members)).toBe('/me');
    expect(redirectFor('OWNER', PAGE_ROLES.me)).toBe('/members');
  });

  it('never redirects a role away from its own start page (no loops)', () => {
    expect(redirectFor('OWNER', PAGE_ROLES.members)).toBeNull(); // /members
    expect(redirectFor('DESK', PAGE_ROLES.desk)).toBeNull(); // /desk
    expect(redirectFor('MEMBER', PAGE_ROLES.me)).toBeNull(); // /me
  });
});

describe('loginErrorKey', () => {
  it('picks the message for each kind of failure', () => {
    expect(loginErrorKey(401)).toBe('login.errors.wrongCredentials');
    expect(loginErrorKey(0)).toBe('login.errors.unreachable');
    expect(loginErrorKey(403)).toBe('login.errors.rejected');
    expect(loginErrorKey(500)).toBe('login.errors.general');
  });
});

describe('isRole', () => {
  it('accepts only the three roles', () => {
    expect(isRole('OWNER')).toBe(true);
    expect(isRole('owner')).toBe(false); // case matters
    expect(isRole('ADMIN')).toBe(false);
    expect(isRole(null)).toBe(false);
  });
});

describe('readSavedSession', () => {
  const session: Session = {
    token: 'abc',
    expiresAt: '2026-12-01T20:00:00Z', // 8 hours after NOW
    email: 'owner@empire-desk.test',
    role: 'OWNER',
    status: 'ACTIVE',
  };

  it('reads a valid, not expired session', () => {
    expect(readSavedSession(JSON.stringify(session), NOW)).toEqual(session);
  });

  it('ignores an expired session', () => {
    const old = { ...session, expiresAt: '2026-12-01T11:00:00Z' };
    expect(readSavedSession(JSON.stringify(old), NOW)).toBeNull();
  });

  it('returns null when nothing is saved', () => {
    expect(readSavedSession(null, NOW)).toBeNull();
  });

  it('returns null for broken text or missing/wrong fields', () => {
    expect(readSavedSession('{not json', NOW)).toBeNull();
    expect(readSavedSession('null', NOW)).toBeNull();
    expect(readSavedSession(JSON.stringify({ ...session, role: 'ADMIN' }), NOW)).toBeNull();
    expect(readSavedSession(JSON.stringify({ ...session, token: 5 }), NOW)).toBeNull();
    expect(readSavedSession(JSON.stringify({ ...session, status: 'MAYBE' }), NOW)).toBeNull();
  });

  it('throws away a session saved before statuses existed (log in again)', () => {
    const old = { ...session, status: undefined }; // JSON.stringify leaves "status" out
    expect(readSavedSession(JSON.stringify(old), NOW)).toBeNull();
  });
});
