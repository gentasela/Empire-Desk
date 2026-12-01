import {
  clockOffset,
  clockText,
  countdownFraction,
  hasQrCode,
  isStale,
  qrBlockedKey,
  qrPath,
  qrViewSize,
  secondsLeft,
  serverNow,
  shouldRefresh,
} from './qr';

// A window that ends at 12:00:30 UTC
const EXPIRES = '2026-12-01T12:00:30Z';
const at = (time: string) => Date.parse(`2026-12-01T${time}Z`); // e.g. at('12:00:10')

describe('clockOffset and serverNow', () => {
  it('measures how far the phone clock is off', () => {
    // The server says 12:00:10, the phone thinks it's 12:00:05: phone is 5 s behind
    expect(clockOffset('2026-12-01T12:00:10Z', at('12:00:05'))).toBe(5000);
    expect(clockOffset('2026-12-01T12:00:10Z', at('12:00:12'))).toBe(-2000); // 2 s ahead
  });

  it('turns the phone time into server time', () => {
    expect(serverNow(at('12:00:05'), 5000)).toBe(at('12:00:10'));
  });
});

describe('secondsLeft', () => {
  it('counts down from 30 to 1', () => {
    expect(secondsLeft(EXPIRES, at('12:00:00'))).toBe(30);
    expect(secondsLeft(EXPIRES, at('12:00:10'))).toBe(20);
    expect(secondsLeft(EXPIRES, at('12:00:29.5'))).toBe(1); // part of a second still counts
  });

  it('is 0 at the end and after it, and never more than 30', () => {
    expect(secondsLeft(EXPIRES, at('12:00:30'))).toBe(0);
    expect(secondsLeft(EXPIRES, at('12:01:00'))).toBe(0);
    expect(secondsLeft(EXPIRES, at('11:59:00'))).toBe(30); // clock far behind: capped
  });
});

describe('countdownFraction', () => {
  it('goes from 1 (fresh) to 0 (time to change)', () => {
    expect(countdownFraction(EXPIRES, at('12:00:00'))).toBe(1);
    expect(countdownFraction(EXPIRES, at('12:00:15'))).toBe(0.5);
    expect(countdownFraction(EXPIRES, at('12:00:40'))).toBe(0);
  });
});

describe('shouldRefresh and isStale', () => {
  it('asks for a new code when the window ends', () => {
    expect(shouldRefresh(EXPIRES, at('12:00:29.9'))).toBe(false);
    expect(shouldRefresh(EXPIRES, at('12:00:30'))).toBe(true);
  });

  it('calls a code stale only when the desk would refuse it (30 s after the end)', () => {
    expect(isStale(EXPIRES, at('12:00:45'))).toBe(false); // the desk still accepts it
    expect(isStale(EXPIRES, at('12:01:00'))).toBe(true);
    expect(isStale(EXPIRES, at('12:05:00'))).toBe(true); // phone was asleep
  });
});

describe('clockText', () => {
  it('shows hours, minutes and seconds in Skopje time', () => {
    expect(clockText(at('12:00:09'))).toBe('13:00:09'); // winter: UTC+1
    expect(clockText(Date.parse('2026-07-01T12:00:09Z'))).toBe('14:00:09'); // summer: UTC+2
  });
});

describe('qrPath and qrViewSize', () => {
  it('draws one 1×1 square per dark module, moved by the quiet zone of 4', () => {
    // A 2×2 grid with dark squares on the diagonal
    const path = qrPath(2, (row, col) => row === col);
    expect(path).toBe('M4 4h1v1h-1zM5 5h1v1h-1z');
  });

  it('draws nothing for an empty grid, and adds the quiet zone to the size', () => {
    expect(qrPath(3, () => false)).toBe('');
    expect(qrViewSize(29)).toBe(37); // 29 + 4 + 4
  });
});

describe('qrBlockedKey and hasQrCode', () => {
  it('explains each status and each backend code', () => {
    expect(qrBlockedKey('FROZEN')).toBe('qr.blocked.QR_FROZEN');
    expect(qrBlockedKey('QR_FROZEN')).toBe('qr.blocked.QR_FROZEN');
    expect(qrBlockedKey('EXPIRED')).toBe('qr.blocked.QR_EXPIRED');
    expect(qrBlockedKey('UPCOMING')).toBe('qr.blocked.QR_UPCOMING');
    expect(qrBlockedKey('NONE')).toBe('qr.blocked.QR_NO_MEMBERSHIP');
    expect(qrBlockedKey('QR_NO_MEMBERSHIP')).toBe('qr.blocked.QR_NO_MEMBERSHIP');
  });

  it('has no message when a code can be shown', () => {
    expect(qrBlockedKey('ACTIVE')).toBeNull();
    expect(qrBlockedKey('EXPIRING')).toBeNull();
    expect(qrBlockedKey('SOMETHING_ELSE')).toBeNull();
    expect(hasQrCode('ACTIVE')).toBe(true);
    expect(hasQrCode('EXPIRING')).toBe(true);
    expect(hasQrCode('FROZEN')).toBe(false);
    expect(hasQrCode('NONE')).toBe(false);
  });
});
