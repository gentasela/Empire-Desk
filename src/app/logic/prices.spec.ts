import { readPrices, suggestedAmount } from './prices';

describe('readPrices', () => {
  it('reads the price of each plan and the day pass', () => {
    expect(
      readPrices({
        MONTH_1: 1500,
        MONTHS_3: 4000,
        MONTHS_6: 7500,
        MONTHS_12: 14000,
        DAY_PASS: 250,
      }),
    ).toEqual({
      MONTH_1: 1500,
      MONTHS_3: 4000,
      MONTHS_6: 7500,
      MONTHS_12: 14000,
      DAY_PASS: 250,
    });
  });

  it('skips unknown plans and values that are not whole, non-negative numbers', () => {
    expect(
      readPrices({ MONTH_1: '1500', MONTHS_3: -1, MONTHS_6: 7.5, MONTHS_12: 14000, WEEK: 500 }),
    ).toEqual({ MONTHS_12: 14000 });
  });

  it('is empty when there is no price list', () => {
    expect(readPrices(undefined)).toEqual({});
    expect(readPrices(null)).toEqual({});
    expect(readPrices('cheap')).toEqual({});
  });
});

describe('suggestedAmount', () => {
  it("is the plan's price, or null when unknown", () => {
    expect(suggestedAmount({ MONTHS_6: 7500 }, 'MONTHS_6')).toBe(7500);
    expect(suggestedAmount({ MONTHS_6: 7500 }, 'MONTH_1')).toBeNull();
    expect(suggestedAmount({}, 'MONTH_1')).toBeNull();
    expect(suggestedAmount({ DAY_PASS: 250 }, 'DAY_PASS')).toBe(250);
  });
});
