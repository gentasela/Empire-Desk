import {
  addMembershipErrorKey,
  amountErrorKey,
  daysLeftText,
  endDateKey,
  formatDate,
  formatMkd,
  isMembershipStatus,
  Membership,
  membershipEndingOn,
  MembershipStatus,
  showsDaysLeft,
  statusBadge,
  todayInGym,
} from './membership';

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
  });

  it('never gives two statuses the same color', () => {
    const all: MembershipStatus[] = ['NONE', 'UPCOMING', 'ACTIVE', 'EXPIRING', 'EXPIRED'];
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
  });
});

describe('membershipEndingOn', () => {
  const item = (id: number, endDate: string): Membership => ({
    id,
    memberId: 1,
    plan: 'MONTH_1',
    startDate: '2026-11-01',
    endDate,
    amountPaid: 1500,
    createdAt: '2026-11-01T10:00:00Z',
    status: 'ACTIVE',
    daysLeft: 10,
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

describe('amountErrorKey', () => {
  it('accepts whole numbers from 0', () => {
    expect(amountErrorKey(0)).toBeNull();
    expect(amountErrorKey(1500)).toBeNull();
  });

  it('explains what is wrong', () => {
    expect(amountErrorKey(null)).toBe('membership.add.errors.amountRequired');
    expect(amountErrorKey(-1)).toBe('membership.add.errors.amountNegative');
    expect(amountErrorKey(1500.5)).toBe('membership.add.errors.amountWhole');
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
