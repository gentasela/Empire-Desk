import {
  expiredKey,
  hasExpired,
  hoursKey,
  notifyMode,
  readWatch,
  shouldNotify,
  watchEnd,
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
  const watch = { until: watchEnd(START, 2), hours: 2 as const };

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
    expect(readWatch(JSON.stringify({ until: 123456, hours: 2 }))).toEqual({
      until: 123456,
      hours: 2,
    });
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
