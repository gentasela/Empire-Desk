import {
  canAddAnyway,
  detailsFormValues,
  duplicateOf,
  editMemberRequest,
  isMacedonianPhone,
  NewMemberForm,
  newMemberErrorKey,
  newMemberErrors,
  newMemberRequest,
  normalizeMkPhone,
} from './new-member';

// A filled-in form with no errors; each test changes what it needs
function form(changes: Partial<NewMemberForm> = {}): NewMemberForm {
  return {
    fullName: 'Arta Berisha',
    phone: '',
    email: '',
    withMembership: false,
    plan: 'MONTH_1',
    startDate: '2026-12-11',
    amountPaid: '',
    ...changes,
  };
}

describe('normalizeMkPhone', () => {
  it('removes spaces and dashes', () => {
    expect(normalizeMkPhone('+389 70 123 456')).toBe('+38970123456');
    expect(normalizeMkPhone(' +389 70-123-456 ')).toBe('+38970123456');
  });

  it('turns local and 00 numbers into +389', () => {
    expect(normalizeMkPhone('070 123 456')).toBe('+38970123456');
    expect(normalizeMkPhone('00389 70 123 456')).toBe('+38970123456');
    expect(normalizeMkPhone('389 70 123 456')).toBe('+38970123456');
  });

  it('leaves other numbers alone (the check then says they are wrong)', () => {
    expect(normalizeMkPhone('+49 170 1234567')).toBe('+491701234567');
    expect(normalizeMkPhone('70 123')).toBe('70123');
  });
});

describe('isMacedonianPhone', () => {
  it('wants +389 and exactly 8 digits', () => {
    expect(isMacedonianPhone('+38970123456')).toBe(true);
    expect(isMacedonianPhone('+3897012345')).toBe(false); // 7 digits
    expect(isMacedonianPhone('+389701234567')).toBe(false); // 9 digits
    expect(isMacedonianPhone('+491701234567')).toBe(false);
    expect(isMacedonianPhone('070123456')).toBe(false);
  });
});

describe('newMemberErrors', () => {
  it('only needs a name', () => {
    expect(newMemberErrors(form())).toEqual({});
    expect(newMemberErrors(form({ fullName: '   ' }))).toEqual({
      fullName: 'newMember.errors.nameRequired',
    });
    expect(newMemberErrors(form({ fullName: 'A'.repeat(101) })).fullName).toBe(
      'newMember.errors.nameLong',
    );
  });

  it('checks the phone and email only when something is typed', () => {
    expect(newMemberErrors(form({ phone: '070 123 456', email: 'arta@empire-desk.test' }))).toEqual(
      {},
    );
    expect(newMemberErrors(form({ phone: '070 123' })).phone).toBe('newMember.errors.phoneInvalid');
    expect(newMemberErrors(form({ email: 'arta@' })).email).toBe('newMember.errors.emailInvalid');
  });

  it('checks the membership fields only when a membership is added', () => {
    expect(newMemberErrors(form({ amountPaid: '' }))).toEqual({}); // no membership: no amount
    expect(newMemberErrors(form({ withMembership: true, amountPaid: '' }))).toEqual({
      amountPaid: 'membership.add.errors.amountRequired',
    });
    expect(
      newMemberErrors(form({ withMembership: true, amountPaid: '-1', startDate: '' })),
    ).toEqual({
      startDate: 'membership.add.errors.startDateRequired',
      amountPaid: 'membership.add.errors.amountNegative',
    });
    expect(newMemberErrors(form({ withMembership: true, amountPaid: '7 500' }))).toEqual({});
  });
});

describe('newMemberRequest', () => {
  it('sends null for what was left empty', () => {
    expect(newMemberRequest(form({ fullName: '  Arta Berisha ' }))).toEqual({
      fullName: 'Arta Berisha',
      phoneNumber: null,
      email: null,
      firstMembership: null,
      allowSharedPhone: false,
    });
  });

  it('says "add anyway" only when asked', () => {
    expect(newMemberRequest(form({ phone: '070 123 456' }), true).allowSharedPhone).toBe(true);
  });

  it('sends the phone as +389…, the email in lowercase, and the membership', () => {
    const request = newMemberRequest(
      form({
        phone: '070 123 456',
        email: ' Arta.Berisha@Empire-Desk.test ',
        withMembership: true,
        plan: 'MONTHS_6',
        amountPaid: '7500',
      }),
    );
    expect(request).toEqual({
      fullName: 'Arta Berisha',
      phoneNumber: '+38970123456',
      email: 'arta.berisha@empire-desk.test',
      firstMembership: { plan: 'MONTHS_6', startDate: '2026-12-11', amountPaid: 7500 },
      allowSharedPhone: false,
    });
  });
});

describe('duplicateOf', () => {
  it('reads the code and the existing member from a 409', () => {
    const body = { code: 'MEMBER_PHONE_EXISTS', details: { memberId: 42 } };
    expect(duplicateOf(409, body)).toEqual({ code: 'MEMBER_PHONE_EXISTS', memberId: 42 });
    const deleted = { code: 'MEMBER_EMAIL_EXISTS', details: { memberId: null } };
    expect(duplicateOf(409, deleted)).toEqual({ code: 'MEMBER_EMAIL_EXISTS', memberId: null });
  });

  it('is null for anything else', () => {
    expect(duplicateOf(400, { code: 'MEMBER_PHONE_EXISTS' })).toBeNull();
    expect(duplicateOf(409, { code: 'SOMETHING_ELSE' })).toBeNull();
    expect(duplicateOf(409, null)).toBeNull();
    expect(duplicateOf(409, 'Conflict')).toBeNull();
  });
});

describe('canAddAnyway', () => {
  it('allows a shared phone (families), never a shared email', () => {
    expect(canAddAnyway({ code: 'MEMBER_PHONE_EXISTS', memberId: 7 })).toBe(true);
    expect(canAddAnyway({ code: 'MEMBER_EMAIL_EXISTS', memberId: 7 })).toBe(false);
  });
});

describe('newMemberErrorKey', () => {
  it('has a message for each kind of failure', () => {
    expect(newMemberErrorKey(400)).toBe('newMember.errors.invalid');
    expect(newMemberErrorKey(403)).toBe('newMember.errors.forbidden');
    expect(newMemberErrorKey(0)).toBe('login.errors.unreachable');
    expect(newMemberErrorKey(500)).toBe('login.errors.general');
  });

  it('says the email is locked when the member logs in with it (editing)', () => {
    expect(newMemberErrorKey(409, { code: 'MEMBER_EMAIL_LOCKED' })).toBe('editMember.emailLocked');
    expect(newMemberErrorKey(409, { code: 'SOMETHING_ELSE' })).toBe('login.errors.general');
  });
});

describe('detailsFormValues', () => {
  it('fills in the edit form: phone spaced out, missing values empty', () => {
    const member = {
      fullName: 'Arta Berisha',
      phoneNumber: '+38970000012',
      email: 'arta.berisha@empire-desk.test',
    };
    expect(detailsFormValues(member)).toEqual({
      fullName: 'Arta Berisha',
      phone: '+389 70 000 012',
      email: 'arta.berisha@empire-desk.test',
    });
    const walkIn = { fullName: 'Besnik Krasniqi', phoneNumber: null, email: null };
    expect(detailsFormValues(walkIn)).toEqual({
      fullName: 'Besnik Krasniqi',
      phone: '',
      email: '',
    });
  });

  it('gives values the form accepts as they are', () => {
    const values = detailsFormValues({
      fullName: 'Arta Berisha',
      phoneNumber: '+38970000012',
      email: null,
    });
    expect(newMemberErrors(form(values))).toEqual({});
  });
});

describe('editMemberRequest', () => {
  it('cleans the details like "New member" and has no membership', () => {
    const request = editMemberRequest(
      form({ fullName: '  Arta Berisha ', phone: '070 000 012', email: ' Arta@Empire-Desk.test ' }),
    );
    expect(request).toEqual({
      fullName: 'Arta Berisha',
      phoneNumber: '+38970000012',
      email: 'arta@empire-desk.test',
      allowSharedPhone: false,
    });
  });

  it('sends null for removed details, and "Save anyway"', () => {
    const request = editMemberRequest(form({ phone: '  ', email: '' }), true);
    expect(request).toEqual({
      fullName: 'Arta Berisha',
      phoneNumber: null,
      email: null,
      allowSharedPhone: true,
    });
  });
});
