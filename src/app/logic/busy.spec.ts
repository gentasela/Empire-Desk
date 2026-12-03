import {
  busyLevel,
  compareWithUsual,
  gymClock,
  heatStep,
  hourText,
  nextOpening,
  minutesOf,
  OpeningHours,
  openHours,
  peopleKey,
  quietestHour,
  usualInside,
  Weekday,
  WEEKDAYS,
} from './busy';

describe('busyLevel', () => {
  it('uses the thresholds 30% / 60% / 85% of the capacity', () => {
    expect(busyLevel(0, 40)).toBe('QUIET');
    expect(busyLevel(11, 40)).toBe('QUIET'); // 27.5%
    expect(busyLevel(12, 40)).toBe('NORMAL'); // exactly 30%
    expect(busyLevel(23, 40)).toBe('NORMAL'); // 57.5%
    expect(busyLevel(24, 40)).toBe('BUSY'); // exactly 60%
    expect(busyLevel(33, 40)).toBe('BUSY'); // 82.5%
    expect(busyLevel(34, 40)).toBe('VERY_BUSY'); // 85%
    expect(busyLevel(55, 40)).toBe('VERY_BUSY'); // more than full
  });

  it('never alarms when there is no capacity', () => {
    expect(busyLevel(10, 0)).toBe('QUIET');
  });
});

describe('heatStep', () => {
  it('is 0 for nobody and 1–4 like the levels', () => {
    expect(heatStep(0, 40)).toBe(0);
    expect(heatStep(0.4, 40)).toBe(1); // a few people now and then: still a little color
    expect(heatStep(12, 40)).toBe(2);
    expect(heatStep(24, 40)).toBe(3);
    expect(heatStep(40, 40)).toBe(4);
  });
});

// A forecast where every day is closed, with a few values set
function forecastWith(values: Partial<Record<Weekday, Record<number, number>>>) {
  const forecast = {} as Record<Weekday, (number | null)[]>;
  for (const day of WEEKDAYS) {
    forecast[day] = Array.from({ length: 24 }, (_, hour) => values[day]?.[hour] ?? null);
  }
  return forecast;
}

describe('openHours', () => {
  it('lists every hour that is open on at least one day', () => {
    const forecast = forecastWith({ MONDAY: { 10: 1, 11: 2 }, SUNDAY: { 18: 0, 21: 3 } });
    expect(openHours(forecast)).toEqual([10, 11, 18, 21]);
  });

  it('is empty when every day is closed', () => {
    expect(openHours(forecastWith({}))).toEqual([]);
  });
});

describe('quietestHour', () => {
  const today = forecastWith({ TUESDAY: { 10: 5, 11: 3, 12: 3, 13: 8, 14: 1, 21: 6 } }).TUESDAY;

  it('finds the quietest hour still to come', () => {
    expect(quietestHour(today, 9)).toBe(14); // before opening: the whole day counts
    expect(quietestHour(today, 15)).toBe(21); // after 14:00 only 21:00 is left
  });

  it('counts the current hour too', () => {
    expect(quietestHour(today, 14)).toBe(14);
  });

  it('takes the earlier hour on a tie', () => {
    expect(quietestHour(today, 11)).toBe(14); // 14:00 has 1
    const tie = forecastWith({ TUESDAY: { 11: 3, 12: 3 } }).TUESDAY;
    expect(quietestHour(tie, 10)).toBe(11);
  });

  it('is null when the gym does not open again today', () => {
    expect(quietestHour(today, 22)).toBeNull();
    expect(quietestHour(forecastWith({}).MONDAY, 0)).toBeNull(); // closed all day
  });
});

describe('hourText', () => {
  it('writes hours with two digits', () => {
    expect(hourText(9)).toBe('09:00');
    expect(hourText(14)).toBe('14:00');
  });
});

describe('gymClock', () => {
  it('gives the weekday and minutes in Skopje, winter and summer', () => {
    expect(gymClock(Date.parse('2026-12-02T17:05:00Z'))).toEqual({
      weekday: 'WEDNESDAY',
      minutes: 18 * 60 + 5,
    });
    expect(gymClock(Date.parse('2026-07-01T17:05:00Z'))).toEqual({
      weekday: 'WEDNESDAY',
      minutes: 19 * 60 + 5,
    });
  });

  it('knows it is already the next day in Skopje', () => {
    // Sunday 23:30 UTC = Monday 00:30 in Skopje (winter)
    expect(gymClock(Date.parse('2026-12-06T23:30:00Z'))).toEqual({
      weekday: 'MONDAY',
      minutes: 30,
    });
  });
});

// The real opening hours, as /api/busy sends them
const HOURS: OpeningHours = {
  MONDAY: { opens: '10:00', closes: '22:00' },
  TUESDAY: { opens: '10:00', closes: '22:00' },
  WEDNESDAY: { opens: '10:00', closes: '22:00' },
  THURSDAY: { opens: '10:00', closes: '22:00' },
  FRIDAY: { opens: '10:00', closes: '22:00' },
  SATURDAY: { opens: '10:00', closes: '22:00' },
  SUNDAY: { opens: '18:30', closes: '22:00' },
};

describe('minutesOf', () => {
  it('turns "HH:mm" into minutes since midnight', () => {
    expect(minutesOf('00:00')).toBe(0);
    expect(minutesOf('10:00')).toBe(600);
    expect(minutesOf('18:30')).toBe(1110);
  });
});

describe('nextOpening', () => {
  it('is later today when the gym has not opened yet', () => {
    // Sunday 6 Dec, 12:00 in Skopje: opens at 18:30
    expect(nextOpening(Date.parse('2026-12-06T11:00:00Z'), HOURS)).toEqual({
      daysAhead: 0,
      weekday: 'SUNDAY',
      time: '18:30',
    });
  });

  it('is tomorrow after closing time', () => {
    // Monday 7 Dec, 23:00 in Skopje
    expect(nextOpening(Date.parse('2026-12-07T22:00:00Z'), HOURS)).toEqual({
      daysAhead: 1,
      weekday: 'TUESDAY',
      time: '10:00',
    });
  });

  it('goes from Saturday night to Sunday evening', () => {
    // Saturday 5 Dec, 22:30 in Skopje
    expect(nextOpening(Date.parse('2026-12-05T21:30:00Z'), HOURS)).toEqual({
      daysAhead: 1,
      weekday: 'SUNDAY',
      time: '18:30',
    });
  });

  it('does not say "opens today" at the very minute it opens', () => {
    // Sunday 18:30 in Skopje: open now, so the next opening is Monday
    expect(nextOpening(Date.parse('2026-12-06T17:30:00Z'), HOURS)?.weekday).toBe('MONDAY');
  });

  it('skips closed days', () => {
    const hours = { ...HOURS, TUESDAY: null, WEDNESDAY: null };
    // Monday 23:00 → Thursday
    expect(nextOpening(Date.parse('2026-12-07T22:00:00Z'), hours)).toEqual({
      daysAhead: 3,
      weekday: 'THURSDAY',
      time: '10:00',
    });
  });

  it('is null when the gym is never open', () => {
    const closed = Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as OpeningHours;
    expect(nextOpening(Date.parse('2026-12-07T22:00:00Z'), closed)).toBeNull();
  });
});

describe('peopleKey', () => {
  it('has a separate text for one person', () => {
    expect(peopleKey(1)).toBe('busy.people.one');
    expect(peopleKey(0)).toBe('busy.people.many');
    expect(peopleKey(12)).toBe('busy.people.many');
  });
});

describe('usualInside', () => {
  const forecast = forecastWith({ MONDAY: { 18: 27.6, 10: 0 } });

  it("reads the forecast's value for this weekday and hour", () => {
    expect(usualInside(forecast, 'MONDAY', 18)).toBe(27.6);
    expect(usualInside(forecast, 'MONDAY', 10)).toBe(0); // open, but usually empty: still a value
  });

  it('is null when the gym is usually closed then', () => {
    expect(usualInside(forecast, 'MONDAY', 23)).toBeNull();
    expect(usualInside(forecast, 'SUNDAY', 18)).toBeNull();
  });
});

describe('compareWithUsual', () => {
  it('counts small differences as about as usual (20% of the usual number)', () => {
    expect(compareWithUsual(28, 28)).toBe('USUAL');
    expect(compareWithUsual(33, 28)).toBe('USUAL'); // +5 is within 5.6
    expect(compareWithUsual(23, 28)).toBe('USUAL'); // −5 is within 5.6
  });

  it('says busier or less busy beyond the margin', () => {
    expect(compareWithUsual(34, 28)).toBe('MORE'); // +6
    expect(compareWithUsual(22, 28)).toBe('LESS'); // −6
  });

  it('uses at least 2 people as the margin when few are usual', () => {
    expect(compareWithUsual(5, 3)).toBe('USUAL'); // +2
    expect(compareWithUsual(6, 3)).toBe('MORE'); // +3
    expect(compareWithUsual(1, 3)).toBe('USUAL'); // −2
    expect(compareWithUsual(0, 3)).toBe('LESS'); // −3
    expect(compareWithUsual(2, 0)).toBe('USUAL'); // usually empty, 2 people: still usual
    expect(compareWithUsual(3, 0)).toBe('MORE');
  });
});
