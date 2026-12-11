import {
  addMembershipErrorKey,
  amountErrorKey,
  canFreeze,
  dateInGym,
  dayCountText,
  daysLeftText,
  errorCode,
  endDateKey,
  formatDate,
  formatDateLong,
  formatMkd,
  formatMonthYear,
  freezeActionKey,
  freezeDaysErrorKey,
  freezeStartErrorKey,
  freezeErrorKey,
  isMembershipStatus,
  Membership,
  membershipEndingOn,
  MEMBERSHIP_PLANS,
  MembershipFreeze,
  MembershipStatus,
  parseAmount,
  showsDaysLeft,
  shortMonthName,
  statusBadge,
  todayInGym,
  wasDate,
} from './membership';

describe('MEMBERSHIP_PLANS', () => {
  it('lists the four plans shortest first (the order of the select and the chart)', () => {
    expect(MEMBERSHIP_PLANS).toEqual(['MONTH_1', 'MONTHS_3', 'MONTHS_6', 'MONTHS_12']);
  });
});

describe('statusBadge', () => {
  it('gives every status its own color and text', () => {
    expect(statusBadge('ACTIVE')).toEqual({
      tone: 'success',
      labelKey: 'membership.status.ACTIVE',
    });
    expect(statusBadge('EXPIRING')).toEqual({
      tone: 'warning',
      labelKey: 'membership.status.EXPIRING',
    });
    expect(statusBadge('EXPIRED')).toEqual({
      tone: 'danger',
      labelKey: 'membership.status.EXPIRED',
    });
    expect(statusBadge('UPCOMING')).toEqual({
      tone: 'gold',
      labelKey: 'membership.status.UPCOMING',
    });
    expect(statusBadge('NONE')).toEqual({ tone: 'muted', labelKey: 'membership.status.NONE' });
    expect(statusBadge('FROZEN')).toEqual({
      tone: 'frozen',
      labelKey: 'membership.status.FROZEN',
    });
  });

  it('never gives two statuses the same color', () => {
    const all: MembershipStatus[] = ['NONE', 'UPCOMING', 'ACTIVE', 'EXPIRING', 'FROZEN', 'EXPIRED'];
    const tones = all.map((status) => statusBadge(status).tone);
    expect(new Set(tones).size).toBe(all.length);
  });
});

describe('endDateKey', () => {
  it('says "Ended" for expired, "Ends" otherwise, nothing for NONE', () => {
    expect(endDateKey('EXPIRED')).toBe('membership.ended');
    expect(endDateKey('ACTIVE')).toBe('membership.ends');
    expect(endDateKey('EXPIRING')).toBe('membership.ends');
    expect(endDateKey('UPCOMING')).toBe('membership.ends');
    expect(endDateKey('NONE')).toBeNull();
  });
});

describe('daysLeftText', () => {
  it('has special texts for the last day and for 1 day', () => {
    expect(daysLeftText(0)).toEqual({ key: 'membership.daysLeft.lastDay', count: 0 });
    expect(daysLeftText(1)).toEqual({ key: 'membership.daysLeft.one', count: 1 });
  });

  it('counts the days otherwise', () => {
    expect(daysLeftText(2)).toEqual({ key: 'membership.daysLeft.many', count: 2 });
    expect(daysLeftText(45)).toEqual({ key: 'membership.daysLeft.many', count: 45 });
  });
});

describe('showsDaysLeft', () => {
  it('only for active and expiring', () => {
    expect(showsDaysLeft('ACTIVE')).toBe(true);
    expect(showsDaysLeft('EXPIRING')).toBe(true);
    expect(showsDaysLeft('EXPIRED')).toBe(false);
    expect(showsDaysLeft('UPCOMING')).toBe(false);
    expect(showsDaysLeft('NONE')).toBe(false);
    expect(showsDaysLeft('FROZEN')).toBe(false); // "Frozen until ..." instead
  });
});

describe('membershipEndingOn', () => {
  const item = (id: number, endDate: string): Membership => ({
    id,
    memberId: 1,
    plan: 'MONTH_1',
    startDate: '2026-11-01',
    endDate,
    originalEndDate: endDate,
    amountPaid: 1500,
    createdAt: '2026-11-01T10:00:00Z',
    status: 'ACTIVE',
    daysLeft: 10,
    freezes: [],
  });

  it('finds the membership with that end date', () => {
    const history = [item(2, '2027-01-04'), item(1, '2026-12-04')];
    expect(membershipEndingOn(history, '2026-12-04')?.id).toBe(1);
  });

  it('returns null when nothing matches or there is no date', () => {
    expect(membershipEndingOn([item(1, '2026-12-04')], '2030-01-01')).toBeNull();
    expect(membershipEndingOn([item(1, '2026-12-04')], null)).toBeNull();
  });
});

describe('formatDateLong', () => {
  it('writes the date in words with the weekday, in each language', () => {
    expect(formatDateLong('2027-06-10', 'en')).toBe('Thursday, 10 June 2027');
    expect(formatDateLong('2027-06-10', 'sq')).toBe('E enjte, 10 qershor 2027');
    expect(formatDateLong('2027-06-10', 'mk')).toBe('Четврток, 10 јуни 2027');
  });

  it('gets Monday and Sunday right (the ends of the week)', () => {
    expect(formatDateLong('2026-12-07', 'en')).toBe('Monday, 7 December 2026');
    expect(formatDateLong('2026-12-13', 'en')).toBe('Sunday, 13 December 2026');
    expect(formatDateLong('2028-02-29', 'en')).toBe('Tuesday, 29 February 2028'); // leap day
  });

  it('shows nothing for an empty or impossible date', () => {
    expect(formatDateLong('', 'en')).toBeNull();
    expect(formatDateLong('2027-02-30', 'en')).toBeNull();
    expect(formatDateLong('0099-01-01', 'en')).toBeNull();
  });
});

describe('formatDate', () => {
  it('uses the month names of each language', () => {
    expect(formatDate('2027-02-28', 'en')).toBe('28 February 2027');
    expect(formatDate('2027-02-28', 'sq')).toBe('28 shkurt 2027');
    expect(formatDate('2027-02-28', 'mk')).toBe('28 февруари 2027');
  });

  it('works for the first and last month, and never moves the day', () => {
    expect(formatDate('2026-01-01', 'en')).toBe('1 January 2026');
    expect(formatDate('2026-12-31', 'sq')).toBe('31 dhjetor 2026');
    expect(formatDate('2026-12-01', 'mk')).toBe('1 декември 2026');
  });
});

describe('formatMkd', () => {
  it('groups thousands the way each language writes them', () => {
    expect(formatMkd(15000, 'en')).toBe('15,000 MKD');
    expect(formatMkd(15000, 'sq')).toBe('15\u00a0000 MKD');
    expect(formatMkd(15000, 'mk')).toBe('15.000 MKD');
  });

  it('handles small and big numbers', () => {
    expect(formatMkd(0, 'en')).toBe('0 MKD');
    expect(formatMkd(999, 'en')).toBe('999 MKD');
    expect(formatMkd(1500, 'en')).toBe('1,500 MKD');
    expect(formatMkd(1234567, 'mk')).toBe('1.234.567 MKD');
  });
});

describe('isMembershipStatus', () => {
  it('accepts only the five statuses', () => {
    expect(isMembershipStatus('ACTIVE')).toBe(true);
    expect(isMembershipStatus('NONE')).toBe(true);
    expect(isMembershipStatus('FROZEN')).toBe(true);
    expect(isMembershipStatus('active')).toBe(false);
    expect(isMembershipStatus(null)).toBe(false);
  });
});

describe('todayInGym', () => {
  it('gives the date in Skopje as YYYY-MM-DD', () => {
    expect(todayInGym(new Date('2026-12-01T10:00:00Z'))).toBe('2026-12-01');
  });

  it("uses the gym's time zone, not UTC", () => {
    // 23:30 UTC on 1 Dec is already 00:30 on 2 Dec in Skopje (winter: UTC+1)
    expect(todayInGym(new Date('2026-12-01T23:30:00Z'))).toBe('2026-12-02');
    // summer: UTC+2
    expect(todayInGym(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
  });
});

describe('parseAmount', () => {
  it('reads whole denars, also with spaces', () => {
    expect(parseAmount('1500')).toBe(1500);
    expect(parseAmount(' 1 500 ')).toBe(1500);
    expect(parseAmount('0')).toBe(0);
  });

  it('is null for empty text and anything that is not a whole number', () => {
    for (const text of ['', '   ', '-500', '1500.5', '1.500', '1,500', '15e2', 'abc']) {
      expect(parseAmount(text), text).toBeNull();
    }
  });
});

describe('amountErrorKey', () => {
  it('accepts whole numbers from 0', () => {
    expect(amountErrorKey('0')).toBeNull();
    expect(amountErrorKey('1500')).toBeNull();
    expect(amountErrorKey('1 500')).toBeNull();
  });

  it('explains what is wrong', () => {
    expect(amountErrorKey('')).toBe('membership.add.errors.amountRequired');
    expect(amountErrorKey('  ')).toBe('membership.add.errors.amountRequired');
    expect(amountErrorKey('-1')).toBe('membership.add.errors.amountNegative');
    expect(amountErrorKey('1500.5')).toBe('membership.add.errors.amountWhole');
    expect(amountErrorKey('1.500')).toBe('membership.add.errors.amountWhole');
    expect(amountErrorKey('abc')).toBe('membership.add.errors.amountWhole');
  });
});

describe('addMembershipErrorKey', () => {
  it('picks the message for each kind of failure', () => {
    expect(addMembershipErrorKey(400)).toBe('membership.add.errors.invalid');
    expect(addMembershipErrorKey(404)).toBe('membership.add.errors.notFound');
    expect(addMembershipErrorKey(0)).toBe('login.errors.unreachable');
    expect(addMembershipErrorKey(500)).toBe('login.errors.general');
  });
});

describe('canFreeze', () => {
  it('only a running membership', () => {
    expect(canFreeze('ACTIVE')).toBe(true);
    expect(canFreeze('EXPIRING')).toBe(true);
    expect(canFreeze('FROZEN')).toBe(false); // end this freeze first
    expect(canFreeze('UPCOMING')).toBe(false);
    expect(canFreeze('EXPIRED')).toBe(false);
    expect(canFreeze('NONE')).toBe(false);
  });
});

describe('freezeActionKey', () => {
  const freeze = (status: MembershipFreeze['status']): MembershipFreeze => ({
    id: 1,
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    days: 10,
    plannedDays: 10,
    endedEarly: false,
    status,
  });

  it('"End" while running, "Cancel" before it starts, nothing when over', () => {
    expect(freezeActionKey(freeze('RUNNING'))).toBe('membership.freezes.end');
    expect(freezeActionKey(freeze('UPCOMING'))).toBe('membership.freezes.cancel');
    expect(freezeActionKey(freeze('DONE'))).toBeNull();
  });
});

describe('dayCountText', () => {
  it('has its own text for 1 day', () => {
    expect(dayCountText(1)).toEqual({ key: 'membership.dayCount.one', count: 1 });
    expect(dayCountText(10)).toEqual({ key: 'membership.dayCount.many', count: 10 });
  });
});

describe('wasDate', () => {
  it('leaves out the year when it is the same as the new end', () => {
    expect(wasDate('2027-02-28', '2027-03-10', 'en')).toBe('28 February');
    expect(wasDate('2027-02-28', '2027-03-10', 'sq')).toBe('28 shkurt');
    expect(wasDate('2027-02-28', '2027-03-10', 'mk')).toBe('28 февруари');
  });

  it('keeps the year when a freeze crossed New Year', () => {
    expect(wasDate('2026-12-28', '2027-01-07', 'en')).toBe('28 December 2026');
  });
});

describe('freezeStartErrorKey', () => {
  // Runs 20 November – 19 December 2026 (both days included)
  const membership = { startDate: '2026-11-20', endDate: '2026-12-19' };
  const outside = 'membership.freeze.errors.startOutside';

  it('allows every day the membership runs, the first and the last one included', () => {
    expect(freezeStartErrorKey('2026-11-20', membership)).toBeNull(); // first day
    expect(freezeStartErrorKey('2026-12-01', membership)).toBeNull();
    expect(freezeStartErrorKey('2026-12-19', membership)).toBeNull(); // last day
  });

  it('refuses a day before the start or after the end', () => {
    expect(freezeStartErrorKey('2026-11-19', membership)).toBe(outside); // one day before
    expect(freezeStartErrorKey('2026-12-20', membership)).toBe(outside); // one day after
    expect(freezeStartErrorKey('2027-06-10', membership)).toBe(outside); // the reported bug
  });

  it('needs a date', () => {
    expect(freezeStartErrorKey('', membership)).toBe('membership.freeze.errors.startDateRequired');
  });
});

describe('freezeDaysErrorKey', () => {
  it('accepts 1 to 60 whole days', () => {
    expect(freezeDaysErrorKey('1')).toBeNull();
    expect(freezeDaysErrorKey('60')).toBeNull();
    expect(freezeDaysErrorKey(' 10 ')).toBeNull(); // spaces are fine
  });

  it('explains what is wrong', () => {
    expect(freezeDaysErrorKey('')).toBe('membership.freeze.errors.daysRequired');
    expect(freezeDaysErrorKey('   ')).toBe('membership.freeze.errors.daysRequired');
    expect(freezeDaysErrorKey('2.5')).toBe('membership.freeze.errors.daysWhole');
    expect(freezeDaysErrorKey('abc')).toBe('membership.freeze.errors.daysWhole');
    expect(freezeDaysErrorKey('0')).toBe('membership.freeze.errors.daysRange');
    expect(freezeDaysErrorKey('61')).toBe('membership.freeze.errors.daysRange');
    expect(freezeDaysErrorKey('-5')).toBe('membership.freeze.errors.daysRange');
  });
});

describe('errorCode', () => {
  it('reads the code from a JSON error body', () => {
    expect(errorCode({ status: 400, code: 'FREEZE_OVERLAP' })).toBe('FREEZE_OVERLAP');
  });

  it('gives null for anything else', () => {
    expect(errorCode(null)).toBeNull(); // empty body
    expect(errorCode('Bad Request')).toBeNull(); // text body
    expect(errorCode({ status: 400 })).toBeNull(); // no code
    expect(errorCode({ code: 42 })).toBeNull(); // not text
  });
});

describe('freezeErrorKey', () => {
  it('gives the exact reason for a known code', () => {
    expect(freezeErrorKey(400, 'FREEZE_OVERLAP')).toBe('membership.freeze.errors.FREEZE_OVERLAP');
    expect(freezeErrorKey(400, 'FREEZE_LATER_MEMBERSHIP')).toBe(
      'membership.freeze.errors.FREEZE_LATER_MEMBERSHIP',
    );
    expect(freezeErrorKey(400, 'FREEZE_NOT_ACTIVE')).toBe(
      'membership.freeze.errors.FREEZE_NOT_ACTIVE',
    );
  });

  it('falls back to the general text for an unknown or missing code', () => {
    expect(freezeErrorKey(400, 'SOMETHING_NEW')).toBe('membership.freeze.errors.notAllowed');
    expect(freezeErrorKey(400)).toBe('membership.freeze.errors.notAllowed');
  });

  it('picks the message for each kind of failure', () => {
    expect(freezeErrorKey(400)).toBe('membership.freeze.errors.notAllowed');
    expect(freezeErrorKey(404)).toBe('membership.freeze.errors.notFound');
    expect(freezeErrorKey(0)).toBe('login.errors.unreachable');
    expect(freezeErrorKey(500)).toBe('login.errors.general');
  });
});

describe('dateInGym', () => {
  it('gives the Skopje date of a moment', () => {
    expect(dateInGym(new Date('2026-11-30T23:30:00Z'))).toBe('2026-12-01'); // already December there
    expect(dateInGym(new Date('2026-12-01T10:00:00Z'))).toBe('2026-12-01');
  });
});

describe('formatMonthYear', () => {
  it('writes the month and year in each language', () => {
    expect(formatMonthYear('2026-12-01', 'en')).toBe('December 2026');
    expect(formatMonthYear('2026-12-01', 'sq')).toBe('dhjetor 2026');
    expect(formatMonthYear('2026-12-01', 'mk')).toBe('декември 2026');
  });
});

describe('shortMonthName', () => {
  it('takes the first 3 letters of our own month names', () => {
    expect(shortMonthName(1, 'en')).toBe('Jan');
    expect(shortMonthName(12, 'sq')).toBe('dhj');
    expect(shortMonthName(6, 'mk')).toBe('јун');
    expect(shortMonthName(7, 'mk')).toBe('јул'); // June and July stay different
  });
});
