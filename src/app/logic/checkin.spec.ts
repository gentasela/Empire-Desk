import {
  addRecent,
  cardView,
  cameraProblem,
  CheckInAnswer,
  decideManual,
  decideScan,
  EMPTY_SCAN_MEMORY,
  finishScan,
  isNewCheckIn,
  IGNORE_SAME_CODE_MS,
  RECENT_MAX,
  RecentEntry,
  refusalResult,
  ScanMemory,
  successResult,
  timeInGym,
} from './checkin';

const CODE_A = 'ED1.12.60000000.aaaa';
const CODE_B = 'ED1.15.60000000.bbbb';

describe('decideScan', () => {
  it('sends the first code and becomes busy', () => {
    const { send, memory } = decideScan(EMPTY_SCAN_MEMORY, CODE_A, 1000);
    expect(send).toBe(true);
    expect(memory).toEqual({ busy: true, lastCode: CODE_A, lastSeenAt: 1000 });
  });

  it('never sends while a request or result is running (not even another code)', () => {
    const busy = decideScan(EMPTY_SCAN_MEMORY, CODE_A, 1000).memory;
    expect(decideScan(busy, CODE_A, 1100).send).toBe(false);
    expect(decideScan(busy, CODE_B, 1100).send).toBe(false);
  });

  it('ignores the same code for a few seconds after the result is gone', () => {
    const free = finishScan(decideScan(EMPTY_SCAN_MEMORY, CODE_A, 1000).memory);
    expect(decideScan(free, CODE_A, 1000 + IGNORE_SAME_CODE_MS - 1).send).toBe(false);
    expect(decideScan(free, CODE_A, 1000 + IGNORE_SAME_CODE_MS).send).toBe(true);
  });

  it('keeps ignoring a code the camera keeps seeing (the phone is still held there)', () => {
    let memory: ScanMemory = finishScan(decideScan(EMPTY_SCAN_MEMORY, CODE_A, 0).memory);
    // Seen every second for 10 seconds: never sent again
    for (let t = 1000; t <= 10_000; t += 1000) {
      const decision = decideScan(memory, CODE_A, t);
      expect(decision.send).toBe(false);
      memory = decision.memory;
    }
  });

  it('remembers sightings of the same code while busy', () => {
    const busy = decideScan(EMPTY_SCAN_MEMORY, CODE_A, 0).memory;
    const seen = decideScan(busy, CODE_A, 3000).memory;
    expect(seen.lastSeenAt).toBe(3000);
  });

  it('does not remember another code seen while busy', () => {
    const busy = decideScan(EMPTY_SCAN_MEMORY, CODE_A, 0).memory;
    expect(decideScan(busy, CODE_B, 100).memory).toEqual(busy);
  });

  it('sends a different code as soon as the desk is free', () => {
    const free = finishScan(decideScan(EMPTY_SCAN_MEMORY, CODE_A, 0).memory);
    expect(decideScan(free, CODE_B, 100).send).toBe(true);
  });

  it('never changes the memory it gets', () => {
    const memory = { ...EMPTY_SCAN_MEMORY };
    decideScan(memory, CODE_A, 0);
    expect(memory).toEqual(EMPTY_SCAN_MEMORY);
  });
});

describe('decideManual', () => {
  it('sends when free and becomes busy', () => {
    expect(decideManual(EMPTY_SCAN_MEMORY)).toEqual({
      send: true,
      memory: { ...EMPTY_SCAN_MEMORY, busy: true },
    });
  });

  it('does not send while busy', () => {
    const busy = decideScan(EMPTY_SCAN_MEMORY, CODE_A, 0).memory;
    expect(decideManual(busy).send).toBe(false);
  });
});

describe('successResult', () => {
  const answer: CheckInAnswer = {
    checkInId: 7,
    memberId: 12,
    fullName: 'Arta Berisha',
    initials: 'AB',
    membershipStatus: 'EXPIRING',
    endDate: '2026-12-05',
    daysLeft: 3,
    checkedInAt: '2026-12-02T17:05:00Z',
  };

  it('is green with the name, initials, status and days left', () => {
    expect(successResult(answer)).toEqual({
      tone: 'success',
      messageKey: 'desk.result.welcome',
      listKey: 'desk.recent.checkedIn',
      params: { name: 'Arta Berisha' },
      fullName: 'Arta Berisha',
      initials: 'AB',
      status: 'EXPIRING',
      daysLeft: { key: 'membership.daysLeft.many', count: 3 },
      dayPass: false,
    });
  });

  it('drops an unknown status instead of showing it', () => {
    const odd = { ...answer, membershipStatus: 'SOMETHING' as never };
    expect(successResult(odd).status).toBeNull();
  });
});

describe('refusalResult', () => {
  const details = { memberId: 12, fullName: 'Arta Berisha' };

  it('is amber for a double scan, with the time in Skopje', () => {
    const result = refusalResult(409, {
      code: 'ALREADY_CHECKED_IN',
      details: { ...details, checkedInAt: '2026-12-02T17:05:00Z' },
    });
    expect(result.tone).toBe('warning');
    expect(result.messageKey).toBe('desk.result.ALREADY_CHECKED_IN');
    expect(result.params).toEqual({ name: 'Arta Berisha', time: '18:05' });
    expect(result.initials).toBe('AB');
  });

  it('still works for a double scan without a time', () => {
    const result = refusalResult(409, { code: 'ALREADY_CHECKED_IN', details });
    expect(result.tone).toBe('warning');
    expect(result.messageKey).toBe('desk.result.alreadyNoTime');
  });

  for (const code of [
    'ACCOUNT_NOT_APPROVED',
    'MEMBERSHIP_FROZEN',
    'MEMBERSHIP_EXPIRED',
    'MEMBERSHIP_UPCOMING',
    'NO_MEMBERSHIP',
  ]) {
    it(`is red with the reason and the name for ${code}`, () => {
      const result = refusalResult(403, { code, details });
      expect(result.tone).toBe('danger');
      expect(result.messageKey).toBe(`desk.result.${code}`);
      expect(result.fullName).toBe('Arta Berisha');
      expect(result.status).toBeNull();
      expect(result.daysLeft).toBeNull();
    });
  }

  it('is red without a name for a bad QR code', () => {
    const result = refusalResult(400, { code: 'QR_EXPIRED' });
    expect(result).toMatchObject({
      tone: 'danger',
      messageKey: 'desk.result.QR_EXPIRED',
      fullName: null,
      initials: null,
      params: {},
    });
    expect(refusalResult(400, { code: 'QR_INVALID' }).messageKey).toBe('desk.result.QR_INVALID');
  });

  it('says "(day pass)" when the earlier visit was a day pass (not "No membership")', () => {
    const result = refusalResult(409, {
      code: 'ALREADY_CHECKED_IN',
      details: { fullName: 'Albana Jashari', checkedInAt: '2026-12-11T10:39:00Z', dayPass: true },
    });
    expect(result).toMatchObject({
      tone: 'warning',
      messageKey: 'desk.result.alreadyDayPass',
      listKey: 'desk.result.alreadyDayPass',
      params: { name: 'Albana Jashari', time: '11:39' },
    });
  });

  it('uses general texts for unknown answers', () => {
    expect(refusalResult(404, null).messageKey).toBe('desk.result.notFound');
    expect(refusalResult(0, null).messageKey).toBe('login.errors.unreachable');
    expect(refusalResult(500, 'oops').messageKey).toBe('login.errors.general');
    expect(refusalResult(403, { code: 'SOMETHING_NEW' }).messageKey).toBe('login.errors.general');
  });

  it('ignores details of the wrong type', () => {
    const result = refusalResult(403, { code: 'NO_MEMBERSHIP', details: { fullName: 42 } });
    expect(result.fullName).toBeNull();
  });
});

describe('timeInGym', () => {
  it('shows hours and minutes in Skopje time', () => {
    expect(timeInGym('2026-12-02T17:05:00Z')).toBe('18:05'); // winter: UTC+1
    expect(timeInGym('2026-07-01T17:05:00Z')).toBe('19:05'); // summer: UTC+2
  });

  it('gives an empty text for a broken time', () => {
    expect(timeInGym('not a time')).toBe('');
  });
});

describe('addRecent', () => {
  const entry = (id: number): RecentEntry => ({
    id,
    time: '18:05',
    result: refusalResult(400, { code: 'QR_INVALID' }),
  });

  it('puts the newest first', () => {
    expect(addRecent([entry(1)], entry(2)).map((e) => e.id)).toEqual([2, 1]);
  });

  it(`keeps at most ${RECENT_MAX}`, () => {
    let list: RecentEntry[] = [];
    for (let id = 1; id <= RECENT_MAX + 3; id++) list = addRecent(list, entry(id));
    expect(list.length).toBe(RECENT_MAX);
    expect(list[0].id).toBe(RECENT_MAX + 3);
  });
});

describe('cameraProblem', () => {
  it('knows when the camera was not allowed', () => {
    expect(cameraProblem(new DOMException('no', 'NotAllowedError'))).toBe('denied');
    expect(cameraProblem(new DOMException('no', 'SecurityError'))).toBe('denied');
  });

  it('knows when there is no camera', () => {
    expect(cameraProblem(new DOMException('none', 'NotFoundError'))).toBe('no-camera');
    expect(cameraProblem(new DOMException('none', 'OverconstrainedError'))).toBe('no-camera');
  });

  it('calls everything else an error', () => {
    expect(cameraProblem(new DOMException('busy', 'NotReadableError'))).toBe('error');
    expect(cameraProblem('strange')).toBe('error');
  });
});

describe('isNewCheckIn', () => {
  const opened = Date.parse('2026-12-02T17:00:00Z'); // the card showed its first code
  const now = Date.parse('2026-12-02T17:05:10Z');

  it('is new when it is after the last one seen and just happened', () => {
    expect(isNewCheckIn('2026-12-02T17:05:00Z', opened, now)).toBe(true);
  });

  it('is not new when it is the one we already saw (or older)', () => {
    const seen = Date.parse('2026-12-02T17:05:00Z');
    expect(isNewCheckIn('2026-12-02T17:05:00Z', seen, now)).toBe(false); // the same one
    expect(isNewCheckIn('2026-12-02T16:30:00Z', opened, now)).toBe(false); // before the page opened
  });

  it('is not new when it is older than 2 minutes', () => {
    const later = Date.parse('2026-12-02T17:07:00Z');
    expect(isNewCheckIn('2026-12-02T17:05:00Z', opened, later)).toBe(true); // exactly 2 minutes: still new
    expect(isNewCheckIn('2026-12-02T17:05:00Z', opened, later + 1)).toBe(false);
  });

  it('ignores a broken time', () => {
    expect(isNewCheckIn('yesterday', opened, now)).toBe(false);
  });
});

describe('cardView', () => {
  const now = Date.parse('2026-12-02T23:30:00Z'); // 00:30 in Skopje
  // Checked in at 00:14 in Skopje; the desk accepts a new check-in 2 hours later
  const latest = {
    checkedInAt: '2026-12-02T23:14:00Z',
    method: 'QR' as const,
    canCheckInAgainAt: '2026-12-03T01:14:00Z',
  };

  it('celebrates first, whatever else is true', () => {
    expect(cardView({ celebrating: true, latest, now, showCode: true })).toBe('celebrate');
  });

  it('shows "You\'re in" until the member could check in again', () => {
    expect(cardView({ celebrating: false, latest, now, showCode: false })).toBe('in');
    const oneMsBefore = Date.parse(latest.canCheckInAgainAt) - 1;
    expect(cardView({ celebrating: false, latest, now: oneMsBefore, showCode: false })).toBe('in');
  });

  it('brings the QR back by itself after 2 hours', () => {
    const then = Date.parse(latest.canCheckInAgainAt); // exactly then: the desk accepts again
    expect(cardView({ celebrating: false, latest, now: then, showCode: false })).toBe('qr');
  });

  it('shows the QR when the member asks for it', () => {
    expect(cardView({ celebrating: false, latest, now, showCode: true })).toBe('qr');
  });

  it('shows the QR without a check-in, or without the time from an older backend', () => {
    expect(cardView({ celebrating: false, latest: null, now, showCode: false })).toBe('qr');
    const old = { checkedInAt: latest.checkedInAt, method: 'QR' as const };
    expect(cardView({ celebrating: false, latest: old, now, showCode: false })).toBe('qr');
  });
});
