import {
  expiredKey,
  hasExpired,
  hoursKey,
  isOwnWatch,
  notifyMode,
  readWatch,
  shouldNotify,
  watchEnd,
  watchOwner,
} from './quiet-watch';

const START = Date.parse('2026-12-03T17:15:00Z'); // 18:15 in Skopje

describe('watchEnd', () => {
  it('adds the chosen hours', () => {
    expect(watchEnd(START, 1)).toBe(Date.parse('2026-12-03T18:15:00Z'));
    expect(watchEnd(START, 2)).toBe(Date.parse('2026-12-03T19:15:00Z'));
    expect(watchEnd(START, 4)).toBe(Date.parse('2026-12-03T21:15:00Z'));
  });
});

describe('hasExpired', () => {
  const watch = { until: watchEnd(START, 2), hours: 2 as const, owner: 'guest' };

  it('is not expired before the end time', () => {
    expect(hasExpired(watch, START)).toBe(false);
    expect(hasExpired(watch, watch.until - 1)).toBe(false);
  });

  it('is expired at and after the end time', () => {
    expect(hasExpired(watch, watch.until)).toBe(true);
    expect(hasExpired(watch, watch.until + 60_000)).toBe(true);
  });
});

describe('shouldNotify', () => {
  it('notifies when the gym is open and quiet (the same rule as the "Quiet" word)', () => {
    expect(shouldNotify({ inside: 6, capacity: 40, open: true })).toBe(true);
    expect(shouldNotify({ inside: 11, capacity: 40, open: true })).toBe(true); // still quiet (27.5%)
    expect(shouldNotify({ inside: 0, capacity: 40, open: true })).toBe(true);
  });

  it('does not notify when it is not quiet', () => {
    expect(shouldNotify({ inside: 12, capacity: 40, open: true })).toBe(false); // normal (30%)
    expect(shouldNotify({ inside: 35, capacity: 40, open: true })).toBe(false); // very busy
  });

  it('keeps waiting while the gym is closed, even with few people inside', () => {
    expect(shouldNotify({ inside: 0, capacity: 40, open: false })).toBe(false);
    expect(shouldNotify({ inside: 3, capacity: 40, open: false })).toBe(false);
  });
});

describe('readWatch', () => {
  it('reads a saved watch', () => {
    const saved = { until: 123456, hours: 2, owner: 'elira.shala@empire-desk.test' };
    expect(readWatch(JSON.stringify(saved))).toEqual(saved);
  });

  it('ignores a watch from an older app version (no owner)', () => {
    expect(readWatch(JSON.stringify({ until: 123456, hours: 2 }))).toBeNull();
    expect(readWatch(JSON.stringify({ until: 123456, hours: 2, owner: '' }))).toBeNull();
    expect(readWatch(JSON.stringify({ until: 123456, hours: 2, owner: 7 }))).toBeNull();
  });

  it('ignores nothing, broken text and wrong fields', () => {
    expect(readWatch(null)).toBeNull();
    expect(readWatch('')).toBeNull();
    expect(readWatch('{not json')).toBeNull();
    expect(readWatch(JSON.stringify({ until: '123', hours: 2 }))).toBeNull(); // not a number
    expect(readWatch(JSON.stringify({ until: 123, hours: 3 }))).toBeNull(); // not one of 1, 2, 4
    expect(readWatch(JSON.stringify({ hours: 1 }))).toBeNull();
    expect(readWatch('null')).toBeNull();
  });
});

describe('watch owner', () => {
  const ELIRA = 'elira.shala@empire-desk.test';
  const DRITON = 'driton.hoxha@empire-desk.test';
  const watchOf = (email: string | null) => ({
    until: 123456,
    hours: 1 as const,
    owner: watchOwner(email),
  });

  it('uses the email when logged in and "guest" when logged out', () => {
    expect(watchOwner(ELIRA)).toBe(ELIRA);
    expect(watchOwner(null)).toBe('guest');
  });

  it('keeps the watch for the same person (also a guest who stays a guest)', () => {
    expect(isOwnWatch(watchOf(ELIRA), ELIRA)).toBe(true);
    expect(isOwnWatch(watchOf(null), null)).toBe(true);
  });

  it('is not yours when another account is logged in', () => {
    expect(isOwnWatch(watchOf(ELIRA), DRITON)).toBe(false);
  });

  it("a guest's watch ends when someone logs in", () => {
    expect(isOwnWatch(watchOf(null), ELIRA)).toBe(false);
  });

  it("a member's watch ends after logout", () => {
    expect(isOwnWatch(watchOf(ELIRA), null)).toBe(false);
  });
});

describe('notifyMode', () => {
  it('knows what the browser allows', () => {
    expect(notifyMode(true, 'granted')).toBe('on');
    expect(notifyMode(true, 'default')).toBe('ask');
    expect(notifyMode(true, 'denied')).toBe('blocked');
    expect(notifyMode(false, undefined)).toBe('unsupported');
  });
});

describe('text keys', () => {
  it('has separate keys for 1 hour', () => {
    expect(hoursKey(1)).toBe('busy.watch.hours.one');
    expect(hoursKey(4)).toBe('busy.watch.hours.many');
    expect(expiredKey(1)).toBe('busy.watch.expired.one');
    expect(expiredKey(2)).toBe('busy.watch.expired.many');
  });
});
