import { formatPhone, initials, parseMemberId, whatsappLink } from './members';

describe('whatsappLink', () => {
  it('uses wa.me with digits only (no "+")', () => {
    expect(whatsappLink('+38970123456')).toBe('https://wa.me/38970123456');
  });

  it('also removes spaces and dashes', () => {
    expect(whatsappLink('+389 70-123 456')).toBe('https://wa.me/38970123456');
  });
});

describe('initials', () => {
  it('takes the first letter of the first and last name', () => {
    expect(initials('Arta Krasniqi')).toBe('AK');
    expect(initials('Arta Besa Krasniqi')).toBe('AK'); // middle name skipped
  });

  it('works with one name, extra spaces, small letters and Cyrillic', () => {
    expect(initials('Besnik')).toBe('B');
    expect(initials('  arta   krasniqi ')).toBe('AK');
    expect(initials('Марија Петровска')).toBe('МП');
  });

  it('gives "?" for an empty name', () => {
    expect(initials('   ')).toBe('?');
  });
});

describe('parseMemberId', () => {
  it('reads a normal id', () => {
    expect(parseMemberId('5')).toBe(5);
    expect(parseMemberId('123')).toBe(123);
  });

  it('refuses anything that is not a positive whole number', () => {
    expect(parseMemberId('abc')).toBeNull();
    expect(parseMemberId('0')).toBeNull();
    expect(parseMemberId('-3')).toBeNull();
    expect(parseMemberId('2.5')).toBeNull();
    expect(parseMemberId('')).toBeNull();
    expect(parseMemberId('99999999999999999999')).toBeNull(); // too big to be exact
  });
});

describe('formatPhone', () => {
  it('groups Macedonian numbers for reading', () => {
    expect(formatPhone('+38970000003')).toBe('+389 70 000 003');
    expect(formatPhone('+38923123456')).toBe('+389 23 123 456'); // Skopje landline
    expect(formatPhone('+389 70 000 003')).toBe('+389 70 000 003'); // already grouped
  });

  it('leaves other numbers as they are', () => {
    expect(formatPhone('+4915112345678')).toBe('+4915112345678'); // Germany
    expect(formatPhone('+3897000000')).toBe('+3897000000'); // too short for +389
  });
});
