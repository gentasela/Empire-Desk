import {
  dayAndMonth,
  endText,
  firstName,
  mailtoUrl,
  remindedText,
  reminderMessage,
  reminderSubject,
  whatsappMessageUrl,
} from './reminders';

const ENDING = { fullName: 'Arta Berisha', endDate: '2026-12-31', daysLeft: 3 };
const ENDED = { fullName: 'David Turner', endDate: '2026-11-28', daysLeft: -5 };

describe('firstName', () => {
  it('takes the first word of the name', () => {
    expect(firstName('Arta Berisha')).toBe('Arta');
    expect(firstName('  Elena   Ristova ')).toBe('Elena');
    expect(firstName('Dren')).toBe('Dren');
  });
});

describe('dayAndMonth', () => {
  it('writes the day and month without the year', () => {
    expect(dayAndMonth('2026-12-31', 'en')).toBe('31 December');
    expect(dayAndMonth('2026-12-31', 'sq')).toBe('31 dhjetor');
    expect(dayAndMonth('2027-01-02', 'mk')).toBe('2 јануари');
  });
});

describe('reminderMessage', () => {
  it('says "ends on" in all three languages', () => {
    expect(reminderMessage(ENDING, 'en')).toBe(
      'Hi Arta, your Empire Gym membership ends on 31 December. You can renew at the front desk. ' +
        'See you at the gym! 💪 – Empire Gym, Debar',
    );
    expect(reminderMessage(ENDING, 'sq')).toBe(
      'Përshëndetje Arta, anëtarësimi yt në Empire Gym mbaron më 31 dhjetor. Mund ta rinovosh në recepsion. ' +
        'Shihemi në palestër! 💪 – Empire Gym, Dibër',
    );
    expect(reminderMessage(ENDING, 'mk')).toBe(
      'Здраво Arta, твојата членарина во Empire Gym истекува на 31 декември. Можеш да ја обновиш на рецепција. ' +
        'Се гледаме во теретана! 💪 – Empire Gym, Дебар',
    );
  });

  it('says "ended on" when the membership has ended', () => {
    expect(reminderMessage(ENDED, 'en')).toBe(
      'Hi David, your Empire Gym membership ended on 28 November. You can renew it at the front desk anytime. ' +
        "We'd love to see you back! 💪 – Empire Gym, Debar",
    );
    expect(reminderMessage(ENDED, 'sq')).toContain('ka mbaruar më 28 nëntor');
    expect(reminderMessage(ENDED, 'mk')).toContain('истече на 28 ноември');
  });

  it('still says "ends" on the last day', () => {
    expect(reminderMessage({ ...ENDING, daysLeft: 0 }, 'en')).toContain('ends on 31 December');
  });
});

describe('reminderSubject', () => {
  it('has a subject in each language', () => {
    expect(reminderSubject('en')).toBe('Your Empire Gym membership');
    expect(reminderSubject('sq')).toBe('Anëtarësimi yt në Empire Gym');
    expect(reminderSubject('mk')).toBe('Твојата членарина во Empire Gym');
  });
});

describe('whatsappMessageUrl', () => {
  it('uses only the digits of the phone and URL-encodes the text', () => {
    expect(whatsappMessageUrl('+389 70 000 012', 'Hi Arta, see you! 💪')).toBe(
      'https://wa.me/38970000012?text=Hi%20Arta%2C%20see%20you!%20%F0%9F%92%AA',
    );
  });

  it('keeps Albanian and Macedonian letters exactly (they come back after decoding)', () => {
    const text = reminderMessage(ENDING, 'mk');
    const url = whatsappMessageUrl('+38970000012', text);
    expect(url).not.toContain(' '); // nothing unencoded
    expect(decodeURIComponent(url.split('?text=')[1])).toBe(text);
  });

  it('encodes "&", "?" and "#" so they cannot break the link', () => {
    expect(whatsappMessageUrl('070 000 012', 'A & B? #1')).toBe(
      'https://wa.me/070000012?text=A%20%26%20B%3F%20%231',
    );
  });
});

describe('mailtoUrl', () => {
  it('fills in subject and text, URL-encoded', () => {
    expect(
      mailtoUrl('arta.berisha@empire-desk.test', 'Your Empire Gym membership', 'Hi Arta, see you!'),
    ).toBe(
      'mailto:arta.berisha@empire-desk.test?subject=Your%20Empire%20Gym%20membership&body=Hi%20Arta%2C%20see%20you!',
    );
  });
});

describe('endText', () => {
  it('says "ends in …" before and "ended … ago" after the end', () => {
    expect(endText(3)).toEqual({ key: 'reminders.ends.many', count: 3 });
    expect(endText(1)).toEqual({ key: 'reminders.ends.one', count: 1 });
    expect(endText(0)).toEqual({ key: 'reminders.ends.today', count: 0 });
    expect(endText(-1)).toEqual({ key: 'reminders.ended.one', count: 1 });
    expect(endText(-2)).toEqual({ key: 'reminders.ended.many', count: 2 }); // a positive number
  });
});

describe('remindedText', () => {
  const now = Date.parse('2026-12-03T10:00:00Z'); // 11:00 in Skopje

  it('counts whole days at the gym', () => {
    expect(remindedText('2026-12-03T08:00:00Z', now)).toEqual({
      key: 'reminders.reminded.today',
      count: 0,
    });
    expect(remindedText('2026-12-02T08:00:00Z', now)).toEqual({
      key: 'reminders.reminded.one',
      count: 1,
    });
    expect(remindedText('2026-11-30T08:00:00Z', now)).toEqual({
      key: 'reminders.reminded.many',
      count: 3,
    });
  });

  it('uses Skopje days, not UTC days', () => {
    // 22:50 UTC on 2 December = 23:50 in Skopje → yesterday; 23:10 UTC = 00:10 on 3 December → today
    expect(remindedText('2026-12-02T22:50:00Z', now).key).toBe('reminders.reminded.one');
    expect(remindedText('2026-12-02T23:10:00Z', now).key).toBe('reminders.reminded.today');
  });
});
