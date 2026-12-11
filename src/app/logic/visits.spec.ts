import { dateInGym } from './membership';
import {
  addDays,
  currentStreak,
  dayLabelKey,
  longestStreak,
  monthGrid,
  monthOf,
  shiftMonth,
  thisWeekText,
  VisitDay,
  visitsByDay,
  visitsInMonth,
  visitsThisWeek,
  visitsKey,
  weekStart,
  weeksKey,
  WEEKLY_GOAL,
} from './visits';

// Short way to write visit days: visit('2026-12-03', 2)
const visit = (day: string, visits = 1): VisitDay => ({ day, visits });

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('finds the Monday of a week (Monday → Sunday)', () => {
    expect(weekStart('2026-12-03')).toBe('2026-11-30'); // Thursday → Monday 30 Nov
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // a Monday stays
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday is the end of the week
    expect(weekStart('2027-01-02')).toBe('2026-12-28'); // a week across New Year
  });

  it('is not moved by summer time', () => {
    // Summer time starts on Sunday 28 March 2027: that Sunday still ends the week of the 22nd
    expect(weekStart('2027-03-28')).toBe('2027-03-22');
    expect(weekStart('2027-03-29')).toBe('2027-03-29');
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
  });

  it("today is the gym's day, also around summer time", () => {
    expect(dateInGym(new Date('2027-03-27T23:30:00Z'))).toBe('2027-03-28'); // 00:30 in Skopje (UTC+1)
    expect(dateInGym(new Date('2027-03-28T22:30:00Z'))).toBe('2027-03-29'); // 00:30 in Skopje (UTC+2)
  });

  it('moves months forward and back across New Year', () => {
    expect(monthOf('2026-12-03')).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, -12)).toEqual({ year: 2025, month: 12 });
  });
});

describe('monthGrid', () => {
  it('starts weeks on Monday, with empty cells before the 1st and after the last day', () => {
    const weeks = monthGrid(2026, 12); // 1 December 2026 is a Tuesday
    expect(weeks[0]).toEqual([
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(weeks.at(-1)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      null,
      null,
      null,
    ]);
    expect(weeks.length).toBe(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean).length).toBe(31);
  });

  it('handles a month that starts on Monday and one that starts on Sunday', () => {
    expect(monthGrid(2027, 2)[0][0]).toBe('2027-02-01'); // 1 February 2027 is a Monday: no empty cell
    expect(monthGrid(2027, 2).flat().filter(Boolean).length).toBe(28);
    const august = monthGrid(2027, 8); // 1 August 2027 is a Sunday: 6 empty cells first
    expect(august[0].filter((cell) => cell === null).length).toBe(6);
    expect(august[0][6]).toBe('2027-08-01');
  });

  it('knows leap years', () => {
    expect(monthGrid(2028, 2).flat().filter(Boolean).length).toBe(29);
  });
});

describe('counting', () => {
  const days = [
    visit('2026-11-29'),
    visit('2026-12-01', 2),
    visit('2026-12-03'),
    visit('2027-01-02'),
  ];

  it('looks up visits per day', () => {
    expect(visitsByDay(days).get('2026-12-01')).toBe(2);
    expect(visitsByDay(days).get('2026-12-02')).toBeUndefined();
  });

  it('counts visits this week (Monday → Sunday)', () => {
    expect(visitsThisWeek(days, '2026-12-03')).toBe(3); // Tue (2) + Thu (1); Sunday the 29th was last week
    expect(visitsThisWeek(days, '2026-12-28')).toBe(1); // the week across New Year: Saturday 2 January
  });

  it('counts visits in a month', () => {
    expect(visitsInMonth(days, 2026, 12)).toBe(3);
    expect(visitsInMonth(days, 2026, 11)).toBe(1);
    expect(visitsInMonth(days, 2027, 1)).toBe(1);
    expect(visitsInMonth([], 2026, 12)).toBe(0);
  });
});

describe('currentStreak', () => {
  // Today: Thursday 3 December 2026 (week of Monday 30 Nov)
  const today = '2026-12-03';

  it('is 0 without any visits', () => {
    expect(currentStreak([], today)).toBe(0);
    expect(longestStreak([])).toBe(0);
  });

  it(`counts weeks in a row with at least ${WEEKLY_GOAL} visits`, () => {
    const days = [
      visit('2026-11-09'),
      visit('2026-11-11'), // week of 9 Nov: 2 ✓
      visit('2026-11-16', 2), //                    week of 16 Nov: 2 (one day) ✓
      visit('2026-11-24'),
      visit('2026-11-29'), // week of 23 Nov: 2 ✓ (Sunday counts)
    ];
    expect(currentStreak(days, today)).toBe(3); // this week has 0 so far: still in progress
  });

  it('counts this week once it reaches the goal', () => {
    const days = [
      visit('2026-11-24'),
      visit('2026-11-26'),
      visit('2026-12-01'),
      visit('2026-12-02'),
    ];
    expect(currentStreak(days, today)).toBe(2);
  });

  it("doesn't break the streak while this week is still in progress", () => {
    const days = [visit('2026-11-24'), visit('2026-11-26'), visit('2026-12-01')]; // this week: 1 of 2
    expect(currentStreak(days, today)).toBe(1);
  });

  it('a week below the goal (or a gap week) breaks it', () => {
    const days = [
      visit('2026-11-09'),
      visit('2026-11-10'), // week of 9 Nov ✓
      // week of 16 Nov: nothing (a gap)
      visit('2026-11-24'),
      visit('2026-11-25'), // week of 23 Nov ✓
    ];
    expect(currentStreak(days, today)).toBe(1);
    expect(currentStreak([visit('2026-11-24')], today)).toBe(0); // last week had only 1
  });

  it('runs across New Year', () => {
    const days = [
      visit('2026-12-22'),
      visit('2026-12-24'), // week of 21 Dec ✓
      visit('2026-12-29'),
      visit('2027-01-02'), // week of 28 Dec (across New Year) ✓
      visit('2027-01-05'),
      visit('2027-01-06'), // week of 4 Jan ✓
    ];
    expect(currentStreak(days, '2027-01-07')).toBe(3);
  });

  it('runs across the switch to summer time', () => {
    const days = [
      visit('2027-03-22'),
      visit('2027-03-28'), // week of 22 Mar (Sunday the 28th: summer time starts) ✓
      visit('2027-03-29'),
      visit('2027-03-30'), // week of 29 Mar ✓
    ];
    expect(currentStreak(days, '2027-03-31')).toBe(2);
  });

  it('can use another goal', () => {
    const days = [visit('2026-11-24'), visit('2026-11-26')];
    expect(currentStreak(days, today, 3)).toBe(0);
    expect(currentStreak(days, today, 1)).toBe(1);
  });
});

describe('longestStreak', () => {
  it('finds the longest run, also when it is not the current one', () => {
    const days = [
      visit('2026-09-07'),
      visit('2026-09-08'), // 4 weeks in a row: Sep 7, 14, 21, 28
      visit('2026-09-14', 2),
      visit('2026-09-21'),
      visit('2026-09-24'),
      visit('2026-09-28'),
      visit('2026-10-01'),
      visit('2026-11-24'),
      visit('2026-11-26'), // later: 1 week
    ];
    expect(longestStreak(days)).toBe(4);
    expect(currentStreak(days, '2026-12-03')).toBe(1);
  });

  it('counts across New Year', () => {
    const days = [
      visit('2026-12-29'),
      visit('2027-01-02'),
      visit('2027-01-05'),
      visit('2027-01-06'),
    ];
    expect(longestStreak(days)).toBe(2);
  });
});

describe('text keys', () => {
  it('has separate keys for 1', () => {
    expect(weeksKey(1)).toBe('visits.weeks.one');
    expect(weeksKey(4)).toBe('visits.weeks.many');
    expect(visitsKey(1)).toBe('visits.count.one');
    expect(visitsKey(0)).toBe('visits.count.many');
    expect(dayLabelKey(0)).toBe('visits.day.none');
    expect(dayLabelKey(1)).toBe('visits.day.one');
    expect(dayLabelKey(3)).toBe('visits.day.many');
  });

  it('says "goal reached" instead of "4 of 2" once the week reaches the goal', () => {
    const params = (count: number) => ({ count, goal: 2 });
    expect(thisWeekText(0, 2)).toEqual({ key: 'visits.thisWeek', params: params(0) });
    expect(thisWeekText(1, 2)).toEqual({ key: 'visits.thisWeek', params: params(1) }); // just below
    expect(thisWeekText(2, 2)).toEqual({ key: 'visits.goalReached', params: params(2) }); // exactly the goal
    expect(thisWeekText(5, 2)).toEqual({ key: 'visits.goalReached', params: params(5) });
  });
});
