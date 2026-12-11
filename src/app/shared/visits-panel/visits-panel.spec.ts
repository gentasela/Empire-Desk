import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { provideTestTranslations } from '../../../testing/translations';
import { VisitDay } from '../../logic/visits';
import { LanguageService } from '../language.service';
import { VisitsPanel } from './visits-panel';

const MY_URL = `${environment.apiUrl}/api/me/visit-days`;
const memberUrl = (id: number) => `${environment.apiUrl}/api/members/${id}/visit-days`;

describe('VisitsPanel', () => {
  let fixture: ComponentFixture<VisitsPanel>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  // "Today" is Thursday 3 December 2026, 11:00 in Skopje (week of Monday 30 Nov).
  // Only Date is fake: Angular's timers stay real, so whenStable() works.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-03T10:00:00Z') });
    TestBed.configureTestingModule({
      imports: [VisitsPanel],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(LanguageService).use('en');
  });

  afterEach(() => {
    vi.useRealTimers();
    backend.verify();
  });

  async function render(memberId: number | null = null, size: 'large' | 'small' = 'large') {
    fixture = TestBed.createComponent(VisitsPanel);
    fixture.componentRef.setInput('memberId', memberId);
    fixture.componentRef.setInput('size', size);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  async function flush(days: VisitDay[], url = MY_URL): Promise<void> {
    backend.expectOne(url).flush(days);
    await fixture.whenStable();
  }

  const text = (selector: string) =>
    el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  const cell = (day: number) =>
    [...el.querySelectorAll('td')].find(
      (td) => td.querySelector('.day-number')?.textContent === String(day),
    )!;
  const label = (day: number) => cell(day).querySelector('.visually-hidden')?.textContent?.trim();
  const click = async (name: string) => {
    (el.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement).click();
    await fixture.whenStable();
  };

  // Two good weeks before this one, and 1 visit so far this week
  const DAYS: VisitDay[] = [
    { day: '2026-11-16', visits: 1 },
    { day: '2026-11-18', visits: 1 },
    { day: '2026-11-24', visits: 2 },
    { day: '2026-12-01', visits: 1 },
  ];

  // ---- States ----

  it('loads the own visits on /me ("Your visits")', async () => {
    await render();
    expect(text('[role="status"]')).toBe('Loading visits…');
    await flush(DAYS);
    expect(text('h2')).toBe('Your visits');
  });

  it('loads a member\'s visits on the member page ("Visits", compact)', async () => {
    await render(12, 'small');
    await flush(DAYS, memberUrl(12));
    expect(text('h2')).toBe('Visits');
    expect(el.querySelector('.visits')?.classList).toContain('small');
  });

  it('shows an error with "Try again"', async () => {
    await render();
    backend.expectOne(MY_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text('[role="alert"]')).toContain("Couldn't load the visits.");
    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await fixture.whenStable();
    await flush(DAYS);
    expect(el.querySelector('table')).toBeTruthy();
  });

  // ---- Streak and counts ----

  it('shows the streak, this week and this month', async () => {
    await render();
    await flush(DAYS);
    expect(text('.streak')).toBe('🔥 2 weeks'); // weeks of 16 and 23 Nov; this week is in progress
    expect(el.querySelector('.streak [aria-hidden="true"]')?.textContent).toBe('🔥'); // decoration
    expect(text('.facts')).toContain('1 of 2 visits this week');
    expect(text('.facts')).toContain('1 visit this month');
  });

  it('encourages a start when there is no streak', async () => {
    await render();
    await flush([]);
    expect(el.querySelector('.streak')).toBeNull();
    expect(text('.start')).toBe('2 visits this week start a streak 💪');
    expect(text('.facts')).toContain('0 of 2 visits this week');
    expect(text('.facts')).toContain('0 visits this month');
  });

  it('says "goal reached" instead of "4 of 2" once this week reaches the goal', async () => {
    await render();
    await flush([
      { day: '2026-12-01', visits: 2 }, // Tuesday: 2 visits
      { day: '2026-12-02', visits: 2 }, // Wednesday: 2 more → 4 this week
    ]);
    expect(text('.facts')).toContain('4 visits this week · weekly goal reached ✓');
    expect(text('.facts')).not.toContain('of 2');
  });

  it('shows the longest streak when it was longer than the current one', async () => {
    await render();
    await flush([
      { day: '2026-10-05', visits: 2 },
      { day: '2026-10-12', visits: 2 },
      { day: '2026-10-19', visits: 2 },
      { day: '2026-11-24', visits: 2 },
    ]);
    expect(text('.streak')).toBe('🔥 1 week');
    expect(text('.facts')).toContain('Longest streak: 3 weeks');
  });

  // ---- The calendar ----

  it('is a real table with weekday headers, Monday first', async () => {
    await render();
    await flush(DAYS);
    const headers = [...el.querySelectorAll('thead th')];
    expect(headers.length).toBe(7);
    expect(headers[0].querySelector('.visually-hidden')?.textContent).toBe('Monday');
    expect(headers[6].querySelector('.visually-hidden')?.textContent).toBe('Sunday');
    expect(text('#visits-month')).toBe('December 2026');
    expect(el.querySelector('table')?.getAttribute('aria-labelledby')).toBe('visits-month');
    const firstWeek = [...el.querySelectorAll('tbody tr')[0].querySelectorAll('td')];
    expect(firstWeek[0].classList).toContain('empty'); // 1 December 2026 is a Tuesday
    expect(firstWeek[1].querySelector('.day-number')?.textContent).toBe('1');
  });

  it('labels every day for screen readers and marks visits with a sign', async () => {
    await render();
    await flush(DAYS);
    expect(label(1)).toBe('1 December 2026, 1 visit');
    expect(cell(1).classList).toContain('visited');
    expect(cell(1).querySelector('.mark')?.textContent).toBe('✓'); // not color alone
    expect(label(2)).toBe('2 December 2026, no visits');
    expect(cell(2).querySelector('.mark')).toBeNull();
  });

  it('highlights today', async () => {
    await render();
    await flush(DAYS);
    expect(cell(3).getAttribute('aria-current')).toBe('date');
    expect(cell(3).classList).toContain('today');
    expect(el.querySelectorAll('[aria-current="date"]').length).toBe(1);
  });

  it('goes back and forth with ‹ ›, within the last 12 months', async () => {
    await render();
    await flush(DAYS);
    const next = el.querySelector('button[aria-label="Next month"]') as HTMLButtonElement;
    expect(next.disabled).toBe(true); // no future months

    await click('Previous month');
    expect(text('#visits-month')).toBe('November 2026');
    expect(label(24)).toBe('24 November 2026, 2 visits');
    expect(el.querySelector('#visits-month')?.getAttribute('aria-live')).toBe('polite');

    for (let i = 0; i < 20; i++) await click('Previous month'); // try to go too far
    expect(text('#visits-month')).toBe('December 2025'); // 12 months back, not more
    expect(
      (el.querySelector('button[aria-label="Previous month"]') as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('uses our own month names in Albanian and Macedonian', async () => {
    await render();
    await flush(DAYS);
    TestBed.inject(LanguageService).use('sq');
    await fixture.whenStable();
    expect(text('#visits-month')).toBe('dhjetor 2026');
    expect(label(1)).toBe('1 dhjetor 2026, 1 vizitë');
    expect(text('.facts')).toContain('1 nga 2 vizita këtë javë');

    TestBed.inject(LanguageService).use('mk');
    await fixture.whenStable();
    expect(text('#visits-month')).toBe('декември 2026');
    expect(text('.streak')).toBe('🔥 2 недели');
  });
});
