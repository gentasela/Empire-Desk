import { isValidPhone, normalizePhone, signupErrorKey } from './signup';

describe('normalizePhone', () => {
  it('removes spaces and dashes', () => {
    expect(normalizePhone('+389 70 123 456')).toBe('+38970123456');
    expect(normalizePhone('+389-70-123-456')).toBe('+38970123456');
    expect(normalizePhone('  +38970123456 ')).toBe('+38970123456');
  });
});

describe('isValidPhone', () => {
  it('accepts "+" and 8 to 15 digits', () => {
    expect(isValidPhone('+38970123456')).toBe(true);
    expect(isValidPhone('+12345678')).toBe(true); // 8 digits
    expect(isValidPhone('+123456789012345')).toBe(true); // 15 digits
  });

  it('refuses numbers without "+", too short/long, or with letters', () => {
    expect(isValidPhone('070123456')).toBe(false); // no country code
    expect(isValidPhone('+1234567')).toBe(false); // 7 digits
    expect(isValidPhone('+1234567890123456')).toBe(false); // 16 digits
    expect(isValidPhone('+389 70 123 456')).toBe(false); // spaces: normalize first
    expect(isValidPhone('+389abc12345')).toBe(false);
  });
});

describe('signupErrorKey', () => {
  it('picks the message for each kind of failure', () => {
    expect(signupErrorKey(409)).toBe('signup.errors.emailTaken');
    expect(signupErrorKey(0)).toBe('login.errors.unreachable');
    expect(signupErrorKey(400)).toBe('login.errors.general');
    expect(signupErrorKey(500)).toBe('login.errors.general');
  });
});
