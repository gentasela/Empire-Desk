import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { provideTestTranslations } from '../../../testing/translations';
import { StatsAnswer } from '../../logic/stats';
import { LanguageService } from '../../shared/language.service';
import { StatsPage } from './stats';

const STATS_URL = `${environment.apiUrl}/api/stats`;

// A gym with some data: 12 months (Jan … Dec 2026), 30 days ending 2 December
function answer(): StatsAnswer {
  return {
    revenue: {
      months: Array.from({ length: 12 }, (_, i) => ({
        month: `2026-${String(i + 1).padStart(2, '0')}`,
        total: i === 11 ? 4500 : 30_000 + i * 1000,
      })),
      thisMonthSoFar: 4500,
      sameTimeLastMonth: 3000,
    },
    members: { active: 42, frozen: 3, expiringSoon: 5, newThisMonth: 7 },
    checkIns: {
      perDay: Array.from({ length: 30 }, (_, i) => {
        const day = new Date(Date.UTC(2026, 10, 3 + i)).toISOString().slice(0, 10); // 3 Nov … 2 Dec
        return { day, count: i % 7 };
      }),
      averagePerWeekday: {
        MONDAY: 12.5,
        TUESDAY: 10,
        WEDNESDAY: 11,
        THURSDAY: 9,
        FRIDAY: 14,
        SATURDAY: 16,
        SUNDAY: 4,
      },
    },
    planMix: { MONTH_1: 3, MONTHS_3: 1, MONTHS_6: 0, MONTHS_12: 1 },
    dayPasses: { count: 12, total: 3000 },
    updatedAt: '2026-12-02T17:05:00Z',
  };
}

describe('StatsPage', () => {
  let fixture: ComponentFixture<StatsPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [StatsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]), // the "Send reminders" link
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(LanguageService).use('en');
    fixture = TestBed.createComponent(StatsPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => backend.verify());

  async function flush(body: StatsAnswer): Promise<void> {
    backend.expectOne(STATS_URL).flush(body);
    await fixture.whenStable();
  }

  const text = (selector: string) =>
    el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  // Each card's texts (label, number, change), joined with a space: Angular removes the
  // spaces between tags, so textContent alone would glue them together
  const cards = () =>
    [...el.querySelectorAll('.card')].map((card) =>
      [...card.querySelectorAll('span')].map((span) => span.textContent?.trim()).join(' '),
    );
  const chart = (index: number) => el.querySelectorAll('app-bar-chart')[index] as HTMLElement;
  // The hidden table's rows as "label value" (each cell read on its own)
  const tableRows = (index: number) =>
    [...chart(index).querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((cell) => cell.textContent?.trim()).join(' '),
    );

  // ---- States ----

  it('shows "Loading…", then the cards and four charts', async () => {
    expect(text('[role="status"]')).toBe('Loading statistics…');
    await flush(answer());
    expect(el.querySelectorAll('.card').length).toBe(6);
    expect(el.querySelectorAll('app-bar-chart').length).toBe(4);
    expect(text('.updated')).toBe('Calculated at 18:05');
  });

  it('shows an error with "Try again"', async () => {
    backend.expectOne(STATS_URL).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text('[role="alert"]')).toContain("Couldn't load the statistics.");

    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await flush(answer());
    expect(el.querySelectorAll('.card').length).toBe(6);
  });

  it('explains the empty page of a new gym', async () => {
    const empty = answer();
    empty.revenue.months.forEach((m) => (m.total = 0));
    empty.revenue.thisMonthSoFar = 0;
    empty.revenue.sameTimeLastMonth = 0;
    empty.members = { active: 0, frozen: 0, expiringSoon: 0, newThisMonth: 0 };
    empty.checkIns.perDay.forEach((d) => (d.count = 0));
    empty.planMix = { MONTH_1: 0, MONTHS_3: 0, MONTHS_6: 0, MONTHS_12: 0 };
    empty.dayPasses = { count: 0, total: 0 };
    await flush(empty);
    expect(el.textContent).toContain(
      'No data yet. The statistics appear after the first memberships and check-ins.',
    );
    expect(el.querySelector('app-bar-chart')).toBeNull();
  });

  // ---- Number cards ----

  it('shows revenue with the change vs the same point last month, and the member numbers', async () => {
    await flush(answer());
    expect(cards()).toEqual([
      'Revenue this month 4,500 MKD +50% vs the same point last month',
      'Active members 42',
      'Frozen 3',
      'Expiring in 7 days 5',
      'New this month 7',
      'Day passes this month 12 3,000 MKD',
    ]);
    expect(el.querySelector('.change')?.classList).toContain('change-up'); // green, the word says "+"
  });

  it('links from "Expiring in 7 days" to the reminders', async () => {
    await flush(answer());
    const link = el.querySelectorAll('.card')[3].querySelector('a');
    expect(link?.getAttribute('href')).toBe('/reminders');
    expect(link?.textContent).toContain('Send reminders');
  });

  it('shows a fall in red with a minus', async () => {
    const down = answer();
    down.revenue.thisMonthSoFar = 2400;
    await flush(down);
    expect(text('.change')).toBe('−20% vs the same point last month');
    expect(el.querySelector('.change')?.classList).toContain('change-down');
  });

  it('says so when there were no payments at this point last month', async () => {
    const first = answer();
    first.revenue.sameTimeLastMonth = 0;
    await flush(first);
    expect(text('.change')).toBe('No payments at this point last month');
  });

  // ---- Charts ----

  it('draws revenue per month with our month names and MKD values', async () => {
    await flush(answer());
    expect(chart(0).querySelector('figcaption')?.textContent).toContain('Revenue per month (MKD)');
    expect(chart(0).querySelectorAll('rect.bar').length).toBe(12);
    expect(tableRows(0)[11]).toBe('December 2026 4,500 MKD');
    expect(tableRows(0)[0]).toBe('January 2026 30,000 MKD');
    const labels = [...chart(0).querySelectorAll('text.axis')].map((t) => t.textContent?.trim());
    expect(labels).toContain('Jan');
    expect(labels).toContain('50,000'); // the axis top: the biggest month is 40,000 → niceMax = 50,000
  });

  it('draws 30 small bars for the check-ins per day', async () => {
    await flush(answer());
    expect(chart(1).querySelectorAll('rect.bar').length).toBe(30);
    expect(tableRows(1)[29]).toBe('2 December 2026 1'); // today last: 29 % 7 = 1
  });

  it('draws 7 bars for the weekdays, with the weekday names', async () => {
    await flush(answer());
    expect(chart(2).querySelectorAll('rect.bar').length).toBe(7);
    expect(tableRows(2)[0]).toBe('Monday 12.5');
    const labels = [...chart(2).querySelectorAll('text.axis')].map((t) => t.textContent?.trim());
    expect(labels).toContain('Mon');
  });

  it('draws the plan mix as horizontal bars with percentages that add up to 100', async () => {
    await flush(answer());
    const values = [...chart(3).querySelectorAll('text.value')].map((t) => t.textContent?.trim());
    expect(values).toEqual(['60% (3)', '20% (1)', '0% (0)', '20% (1)']);
    expect(tableRows(3)[0]).toBe('1 month 60% (3)');
  });

  it('shows the 6-month plan between 3 and 12 months', async () => {
    const withSix = answer();
    withSix.planMix = { MONTH_1: 5, MONTHS_3: 2, MONTHS_6: 2, MONTHS_12: 1 };
    await flush(withSix);
    expect(tableRows(3)).toEqual([
      '1 month 50% (5)',
      '3 months 20% (2)',
      '6 months 20% (2)',
      '12 months 10% (1)',
    ]);
  });

  it('counts 0 for the 6-month plan when the backend does not send it (older version)', async () => {
    const older = answer();
    older.planMix = { MONTH_1: 3, MONTHS_3: 1, MONTHS_12: 1 } as typeof older.planMix; // no MONTHS_6
    await flush(older);
    expect(tableRows(3)[2]).toBe('6 months 0% (0)');
  });

  it('shows "<1%" for a plan with sales that rounds to 0%', async () => {
    const few = answer();
    few.planMix = { MONTH_1: 804, MONTHS_3: 108, MONTHS_6: 0, MONTHS_12: 1 };
    await flush(few);
    const values = [...chart(3).querySelectorAll('text.value')].map((t) => t.textContent?.trim());
    expect(values).toEqual(['88% (804)', '12% (108)', '0% (0)', '<1% (1)']);
  });

  it('switches the labels and numbers to Albanian and Macedonian', async () => {
    await flush(answer());
    TestBed.inject(LanguageService).use('sq');
    await fixture.whenStable();
    expect(cards()[0]).toContain('4 500 MKD');
    expect(tableRows(0)[11]).toBe('dhjetor 2026 4 500 MKD');
    expect(tableRows(2)[0]).toBe('e hënë 12,5'); // decimal comma

    TestBed.inject(LanguageService).use('mk');
    await fixture.whenStable();
    expect(tableRows(0)[11]).toBe('декември 2026 4.500 MKD');
    expect(tableRows(3)[0]).toBe('1 месец 60% (3)');
  });
});
