import {
  barSize,
  changeText,
  dayOfMonth,
  formatNumber,
  isEmptyStats,
  monthLabels,
  niceMax,
  percentages,
  percentChange,
  shareText,
  StatsAnswer,
} from './stats';

describe('percentChange', () => {
  it('compares with the same point last month, rounded', () => {
    expect(percentChange(1500, 1000)).toBe(50);
    expect(percentChange(900, 1000)).toBe(-10);
    expect(percentChange(1000, 1000)).toBe(0);
    expect(percentChange(1000, 3000)).toBe(-67); // −66.67 → −67
    expect(percentChange(0, 1000)).toBe(-100);
  });

  it('is null when last month was 0 (no division by zero)', () => {
    expect(percentChange(1500, 0)).toBeNull();
    expect(percentChange(0, 0)).toBeNull();
  });
});

describe('changeText', () => {
  it('picks the text for up, down, same and nothing to compare', () => {
    expect(changeText(12)).toEqual({ tone: 'up', key: 'stats.change.up', percent: 12 });
    expect(changeText(-5)).toEqual({ tone: 'down', key: 'stats.change.down', percent: 5 }); // no "−−5"
    expect(changeText(0)).toEqual({ tone: 'same', key: 'stats.change.same', percent: 0 });
    expect(changeText(null)).toEqual({ tone: 'none', key: 'stats.change.none', percent: 0 });
  });
});

describe('niceMax', () => {
  it('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect(niceMax(37)).toBe(50);
    expect(niceMax(45_000)).toBe(50_000);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(2)).toBe(2);
    expect(niceMax(1)).toBe(1);
    expect(niceMax(0.4)).toBe(1); // averages below 1 still get a scale
    expect(niceMax(10)).toBe(10); // exactly on a nice number
    expect(niceMax(101)).toBe(200);
    expect(niceMax(1500)).toBe(2000);
  });

  it('is 0 when there is no data', () => {
    expect(niceMax(0)).toBe(0);
  });
});

describe('barSize', () => {
  it('scales the value to the space', () => {
    expect(barSize(25, 50, 200)).toBe(100);
    expect(barSize(50, 50, 200)).toBe(200);
    expect(barSize(0, 50, 200)).toBe(0);
  });

  it('never goes outside the space, and is 0 without a scale', () => {
    expect(barSize(80, 50, 200)).toBe(200);
    expect(barSize(-3, 50, 200)).toBe(0);
    expect(barSize(10, 0, 200)).toBe(0);
  });
});

describe('percentages', () => {
  it('always adds up to 100', () => {
    expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentages([2, 1])).toEqual([67, 33]);
    expect(percentages([7, 2, 1])).toEqual([70, 20, 10]);
    expect(percentages([1, 1, 1, 1, 1, 1])).toEqual([17, 17, 17, 17, 16, 16]);
    for (const counts of [
      [3, 3, 1],
      [5, 7, 11],
      [1, 98, 1],
      [13, 0, 2],
    ]) {
      expect(percentages(counts).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });

  it('gives the missing point to the biggest remainder', () => {
    // 1/8 = 12.5, 3/8 = 37.5, 4/8 = 50 → 12 + 37 + 50 = 99; tie between 12.5 and 37.5 → the first
    expect(percentages([1, 3, 4])).toEqual([13, 37, 50]);
  });

  it('is all 0 when nothing was sold', () => {
    expect(percentages([0, 0, 0])).toEqual([0, 0, 0]);
  });
});

describe('labels', () => {
  it('names months with our own lists', () => {
    expect(monthLabels('2026-12', 'en')).toEqual({ short: 'Dec', full: 'December 2026' });
    expect(monthLabels('2027-01', 'sq')).toEqual({ short: 'jan', full: 'janar 2027' });
    expect(monthLabels('2026-02', 'mk')).toEqual({ short: 'фев', full: 'февруари 2026' });
  });

  it('shows the day of the month without a leading zero', () => {
    expect(dayOfMonth('2026-12-02')).toBe('2');
    expect(dayOfMonth('2026-11-30')).toBe('30');
  });
});

describe('isEmptyStats', () => {
  // A brand-new gym: everything 0
  function empty(): StatsAnswer {
    return {
      revenue: {
        months: [{ month: '2026-12', total: 0 }],
        thisMonthSoFar: 0,
        sameTimeLastMonth: 0,
      },
      members: { active: 0, frozen: 0, expiringSoon: 0, newThisMonth: 0 },
      checkIns: {
        perDay: [{ day: '2026-12-02', count: 0 }],
        averagePerWeekday: {
          MONDAY: 0,
          TUESDAY: 0,
          WEDNESDAY: 0,
          THURSDAY: 0,
          FRIDAY: 0,
          SATURDAY: 0,
          SUNDAY: 0,
        },
      },
      planMix: { MONTH_1: 0, MONTHS_3: 0, MONTHS_6: 0, MONTHS_12: 0 },
      dayPasses: { count: 0, total: 0 },
      updatedAt: '2026-12-02T13:00:00Z',
    };
  }

  it('is empty when there is nothing at all', () => {
    expect(isEmptyStats(empty())).toBe(true);
  });

  it('is not empty as soon as there is anything', () => {
    const withMember = empty();
    withMember.members.newThisMonth = 1;
    expect(isEmptyStats(withMember)).toBe(false);

    const withCheckIn = empty();
    withCheckIn.checkIns.perDay[0].count = 1;
    expect(isEmptyStats(withCheckIn)).toBe(false);

    const withMoney = empty();
    withMoney.revenue.months[0].total = 1500;
    expect(isEmptyStats(withMoney)).toBe(false);

    const withFreeDayPass = empty(); // a free day pass: no money, but a visitor
    withFreeDayPass.dayPasses.count = 1;
    expect(isEmptyStats(withFreeDayPass)).toBe(false);
  });
});

describe('formatNumber', () => {
  it('writes thousands and one decimal like each language', () => {
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5');
    expect(formatNumber(1234.5, 'sq')).toBe('1\u00a0234,5');
    expect(formatNumber(1234.5, 'mk')).toBe('1.234,5');
  });

  it('leaves out ",0" and rounds to one decimal', () => {
    expect(formatNumber(12, 'mk')).toBe('12');
    expect(formatNumber(2.66, 'en')).toBe('2.7');
    expect(formatNumber(0.5, 'sq')).toBe('0,5');
    expect(formatNumber(0, 'en')).toBe('0');
  });
});

describe('shareText', () => {
  it('writes the percentage', () => {
    expect(shareText(62, 31)).toBe('62%');
    expect(shareText(1, 3)).toBe('1%');
  });

  it('says "<1%" when something was sold but it rounds to 0%', () => {
    expect(shareText(0, 2)).toBe('<1%');
  });

  it('says "0%" when nothing was sold', () => {
    expect(shareText(0, 0)).toBe('0%');
  });

  it('works with the real numbers of the demo (804 / 108 / 1 sold)', () => {
    const counts = [804, 108, 1];
    const shares = percentages(counts); // [88, 12, 0]: adds up to 100
    expect(shares.map((share, i) => shareText(share, counts[i]))).toEqual(['88%', '12%', '<1%']);
  });
});
