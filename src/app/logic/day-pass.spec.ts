import {
  canBuyDayPass,
  comparableName,
  DayPassForm,
  dayPassErrors,
  dayPassFailure,
  dayPassRequest,
  dayPassResult,
  guestNameSearches,
  membersNamed,
} from './day-pass';

// A filled-in form with no errors (a guest); each test changes what it needs
function form(changes: Partial<DayPassForm> = {}): DayPassForm {
  return { who: 'guest', memberId: null, guestName: '', amountPaid: '250', ...changes };
}

describe('dayPassErrors', () => {
  it('accepts a guest without a name', () => {
    expect(dayPassErrors(form())).toEqual({});
  });

  it('needs a chosen member when it is for a member', () => {
    expect(dayPassErrors(form({ who: 'member' }))).toEqual({
      member: 'dayPass.errors.chooseMember',
    });
    expect(dayPassErrors(form({ who: 'member', memberId: 7 }))).toEqual({});
  });

  it('limits the guest name to 100 characters', () => {
    expect(dayPassErrors(form({ guestName: 'a'.repeat(101) })).guestName).toBe(
      'dayPass.errors.nameLong',
    );
    expect(dayPassErrors(form({ guestName: ` ${'a'.repeat(100)} ` }))).toEqual({}); // spaces don't count
    // A long name typed before switching to "member" doesn't matter
    expect(dayPassErrors(form({ who: 'member', memberId: 7, guestName: 'a'.repeat(101) }))).toEqual(
      {},
    );
  });

  it('checks the amount like every amount field', () => {
    expect(dayPassErrors(form({ amountPaid: '' })).amountPaid).toBe(
      'membership.add.errors.amountRequired',
    );
    expect(dayPassErrors(form({ amountPaid: '2.5' })).amountPaid).toBeDefined();
    expect(dayPassErrors(form({ amountPaid: '0' }))).toEqual({}); // free (e.g. a trial)
  });
});

describe('canBuyDayPass', () => {
  it('is only for members without a running membership', () => {
    expect(canBuyDayPass('ACTIVE')).toBe(false);
    expect(canBuyDayPass('EXPIRING')).toBe(false);
    expect(canBuyDayPass('EXPIRED')).toBe(true);
    expect(canBuyDayPass('NONE')).toBe(true);
    expect(canBuyDayPass('FROZEN')).toBe(true);
    expect(canBuyDayPass('UPCOMING')).toBe(true);
  });
});

describe('dayPassRequest', () => {
  it('sends a guest with a trimmed name, or none', () => {
    expect(dayPassRequest(form({ guestName: '  Mia Clark ', amountPaid: ' 250 ' }))).toEqual({
      memberId: null,
      guestName: 'Mia Clark',
      amountPaid: 250,
    });
    expect(dayPassRequest(form({ guestName: '   ' })).guestName).toBeNull();
  });

  it('sends only the member for a member (a name typed before is dropped)', () => {
    expect(dayPassRequest(form({ who: 'member', memberId: 7, guestName: 'Mia' }))).toEqual({
      memberId: 7,
      guestName: null,
      amountPaid: 250,
    });
  });
});

describe('dayPassResult', () => {
  const answer = {
    checkInId: 1,
    memberId: 7,
    fullName: 'Besnik Krasniqi',
    amountPaid: 250,
    checkedInAt: '2026-12-11T17:05:00Z',
  };

  it('is green "Day pass · checked in" with the name and initials', () => {
    expect(dayPassResult(answer)).toEqual({
      tone: 'success',
      messageKey: 'desk.result.dayPass',
      listKey: 'desk.recent.dayPass',
      params: { name: 'Besnik Krasniqi' },
      fullName: 'Besnik Krasniqi',
      initials: 'BK',
      status: null,
      daysLeft: null,
      dayPass: true,
    });
  });

  it('has no name or initials for a guest without a name', () => {
    const guest = dayPassResult({ ...answer, memberId: null, fullName: null });
    expect(guest.fullName).toBeNull();
    expect(guest.initials).toBeNull();
    expect(guest.dayPass).toBe(true); // the page writes "Guest"
  });
});

describe('dayPassFailure', () => {
  const already = {
    code: 'ALREADY_CHECKED_IN',
    details: { fullName: 'Besnik Krasniqi', checkedInAt: '2026-12-11T17:05:00Z' },
  };

  it('never gives a guest a "member" message', () => {
    // e.g. a 404 from an older backend that doesn't know /api/day-passes yet
    expect(dayPassFailure(404, null, true).key).toBe('dayPass.errors.general');
    expect(dayPassFailure(409, already, true).key).toBe('dayPass.errors.general');
    expect(dayPassFailure(409, { code: 'MEMBERSHIP_RUNNING' }, true).key).toBe(
      'dayPass.errors.general',
    );
  });

  it('explains the member cases', () => {
    expect(dayPassFailure(409, already, false)).toEqual({
      key: 'desk.result.ALREADY_CHECKED_IN',
      params: { time: '18:05' },
    });
    const afterDayPass = { ...already, details: { ...already.details, dayPass: true } };
    expect(dayPassFailure(409, afterDayPass, false).key).toBe('desk.result.alreadyDayPass');
    expect(dayPassFailure(409, { code: 'ALREADY_CHECKED_IN' }, false).key).toBe(
      'desk.result.alreadyNoTime',
    );
    expect(dayPassFailure(409, { code: 'MEMBERSHIP_RUNNING' }, false).key).toBe(
      'desk.result.MEMBERSHIP_RUNNING',
    );
    expect(dayPassFailure(404, null, false).key).toBe('desk.result.notFound');
  });

  it('has a fitting message for everyone else, and a general one for the unexpected', () => {
    for (const forGuest of [true, false]) {
      expect(dayPassFailure(0, null, forGuest).key).toBe('login.errors.unreachable');
      expect(dayPassFailure(403, null, forGuest).key).toBe('dayPass.errors.forbidden');
      expect(dayPassFailure(400, null, forGuest).key).toBe('dayPass.errors.invalid');
      expect(dayPassFailure(500, 'oops', forGuest).key).toBe('dayPass.errors.general');
      expect(dayPassFailure(-1, null, forGuest).key).toBe('dayPass.errors.general'); // not HTTP
    }
  });
});

describe('comparableName', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(comparableName('  Albána  JASHARI ')).toBe('albana jashari');
    expect(comparableName('Arbër Çela')).toBe('arber cela');
  });
});

describe('guestNameSearches', () => {
  it('searches the first 3 letters of each word, without repeats', () => {
    expect(guestNameSearches('Albana Jashari')).toEqual(['alb', 'jas']);
    expect(guestNameSearches(' Ana  Anastasova ')).toEqual(['ana']);
    expect(guestNameSearches('Jo')).toEqual(['jo']);
  });

  it('skips single letters and searches at most 3 words', () => {
    expect(guestNameSearches('A')).toEqual([]);
    expect(guestNameSearches('Mia B Clark')).toEqual(['mia', 'cla']);
    expect(guestNameSearches('Ana Maria Elena Rosa')).toHaveLength(3);
  });
});

describe('membersNamed', () => {
  const members = [
    { id: 1, fullName: 'Albana Jashari' },
    { id: 2, fullName: 'Albana Krasniqi' },
    { id: 3, fullName: 'Arbër Hoxha' },
  ];
  const ids = (guestName: string) => membersNamed(guestName, members).map((m) => m.id);

  it('finds the same name in any case and without accents', () => {
    expect(ids('albana jashari')).toEqual([1]);
    expect(ids('ALBÁNA JASHARI')).toEqual([1]);
    expect(ids('Arber Hoxha')).toEqual([3]); // ë typed as e
  });

  it('finds a part of the name: the start of each word', () => {
    expect(ids('Albana')).toEqual([1, 2]);
    expect(ids('Alb Jash')).toEqual([1]);
    expect(ids('Hoxha')).toEqual([3]);
  });

  it('does not find other names', () => {
    expect(ids('Ana')).toEqual([]); // not the start of "Albana"
    expect(ids('Albana Hoxha')).toEqual([]);
    expect(ids('Mia Clark')).toEqual([]);
    expect(ids('   ')).toEqual([]);
  });

  it('lists a member found by two searches only once', () => {
    expect(membersNamed('Albana Jashari', [...members, members[0]]).map((m) => m.id)).toEqual([1]);
  });
});
