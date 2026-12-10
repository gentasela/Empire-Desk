import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../../environments/environment';
import { provideTestTranslations } from '../../../testing/translations';
import { BusyAnswer, Weekday, WEEKDAYS } from '../../logic/busy';
import { BUSY_REFRESH_MS } from '../../shared/busy-feed';
import { BusyPage } from './busy';

const BUSY_URL = `${environment.apiUrl}/api/busy`;

// A forecast like the real one: Monday–Saturday 10–21, Sunday 18–21.
// Wednesday has its own numbers, every other open hour has 4.2 people.
function forecast(): Record<Weekday, (number | null)[]> {
  const wednesday: Record<number, number> = {
    10: 5,
    11: 3.4,
    12: 9,
    13: 20,
    14: 2.6,
    15: 1.2,
    16: 8,
  };
  const result = {} as Record<Weekday, (number | null)[]>;
  for (const day of WEEKDAYS) {
    result[day] = Array.from({ length: 24 }, (_, hour) => {
      const opens = day === 'SUNDAY' ? 18 : 10;
      if (hour < opens || hour > 21) return null; // closed
      return day === 'WEDNESDAY' ? (wednesday[hour] ?? 6) : 4.2;
    });
  }
  return result;
}

// Wednesday 2 December 2026, 14:05 in Skopje
function answer(changes: Partial<BusyAnswer['now']> = {}, weeksUsed = 4): BusyAnswer {
  return {
    now: { inside: 12, capacity: 40, open: true, updatedAt: '2026-12-02T13:05:00Z', ...changes },
    forecast: forecast(),
    weeksUsed,
    hours: {
      MONDAY: { opens: '10:00', closes: '22:00' },
      TUESDAY: { opens: '10:00', closes: '22:00' },
      WEDNESDAY: { opens: '10:00', closes: '22:00' },
      THURSDAY: { opens: '10:00', closes: '22:00' },
      FRIDAY: { opens: '10:00', closes: '22:00' },
      SATURDAY: { opens: '10:00', closes: '22:00' },
      SUNDAY: { opens: '18:30', closes: '22:00' },
    },
  };
}

describe('BusyPage', () => {
  let fixture: ComponentFixture<BusyPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  // Only the 1-minute timer is fake; Angular's own drawing uses setTimeout, which stays real
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    TestBed.configureTestingModule({
      imports: [BusyPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BusyPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    setVisibility('visible');
    backend.verify();
  });

  async function flush(body: BusyAnswer): Promise<void> {
    backend.expectOne(BUSY_URL).flush(body);
    await fixture.whenStable();
  }

  function setVisibility(state: 'visible' | 'hidden'): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  const text = (selector: string) =>
    el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  // ---- Right now ----

  it('shows "Loading…", then the people inside and the level', async () => {
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Loading…');
    await flush(answer());
    expect(text('.inside')).toBe('12 people inside');
    expect(text('.level')).toBe('Normal'); // 12 of 40 = 30%
    expect(el.querySelector('.level')?.classList).toContain('level-NORMAL'); // the color
    expect(text('.now')).toContain('Updated at 14:05');
  });

  it('says "person" for one', async () => {
    await flush(answer({ inside: 1 }));
    expect(text('.inside')).toBe('1 person inside');
    expect(text('.level')).toBe('Quiet');
  });

  it('says when the gym is closed and when it opens', async () => {
    // Sunday 6 December, 12:00 in Skopje: opens at 18:30
    await flush(answer({ open: false, inside: 0, updatedAt: '2026-12-06T11:00:00Z' }));
    expect(text('.inside')).toBe('Closed now');
    expect(text('.opens')).toBe('Opens today at 18:30');
    expect(el.querySelector('.level')).toBeNull();
  });

  it('says "tomorrow" after closing time', async () => {
    // Wednesday 22:30 in Skopje
    await flush(answer({ open: false, inside: 0, updatedAt: '2026-12-02T21:30:00Z' }));
    expect(text('.opens')).toBe('Opens tomorrow at 10:00');
  });

  it('uses the opening hours from the backend', async () => {
    // The owner changed Thursday to 07:00 in the settings: Wednesday 22:30 → "tomorrow at 07:00"
    const changed = answer({ open: false, inside: 0, updatedAt: '2026-12-02T21:30:00Z' });
    changed.hours.THURSDAY = { opens: '07:00', closes: '22:00' };
    await flush(changed);
    expect(text('.opens')).toBe('Opens tomorrow at 07:00');
  });

  it('leaves out "Opens …" when the answer has no opening hours (older backend)', async () => {
    const old: Partial<BusyAnswer> = answer({ open: false, inside: 0 });
    delete old.hours;
    await flush(old as BusyAnswer);
    expect(text('.inside')).toBe('Closed now');
    expect(el.querySelector('.opens')).toBeNull();
  });

  it('shows an error with "Try again"', async () => {
    backend.expectOne(BUSY_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text('[role="alert"]')).toContain("Couldn't load how busy the gym is.");

    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(text('[role="status"]')).toContain('Loading…');
    await flush(answer());
    expect(text('.inside')).toBe('12 people inside');
  });

  // ---- Refreshing ----

  it('refreshes every minute', async () => {
    await flush(answer());
    vi.advanceTimersByTime(BUSY_REFRESH_MS);
    await flush(answer({ inside: 30 }));
    expect(text('.inside')).toBe('30 people inside');
    expect(text('.level')).toBe('Busy');
  });

  it('keeps the old numbers when a refresh fails, and says so', async () => {
    await flush(answer());
    vi.advanceTimersByTime(BUSY_REFRESH_MS);
    backend.expectOne(BUSY_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text('.inside')).toBe('12 people inside');
    expect(text('.now')).toContain("Couldn't update. Trying again in a minute.");
  });

  it('does not refresh while the tab is hidden, and refreshes at once when it is back', async () => {
    await flush(answer());
    setVisibility('hidden');
    vi.advanceTimersByTime(BUSY_REFRESH_MS * 5);
    expect(backend.match(BUSY_URL).length).toBe(0);

    setVisibility('visible');
    await flush(answer({ inside: 3 }));
    expect(text('.inside')).toBe('3 people inside');
  });

  it('stops refreshing when the page is left', async () => {
    await flush(answer());
    fixture.destroy();
    vi.advanceTimersByTime(BUSY_REFRESH_MS * 3);
    expect(backend.match(BUSY_URL).length).toBe(0);
  });

  // ---- Compared with a usual day ----
  // The test forecast: Wednesday 13:00 usually 20 people, 14:00 usually 2.6

  it('says "Busier than usual" and what is usual now', async () => {
    await flush(answer({ inside: 12 })); // Wednesday 14:05: 12 inside, 2.6 usual
    expect(text('.usual .compare')).toBe('Busier than usual');
    expect(el.querySelector('.usual .compare')?.classList).toContain('compare-MORE');
    expect(text('.usual .muted')).toBe('Wednesdays at 14:00 usually have 3 people inside.');
  });

  it('says "About as usual" for small differences', async () => {
    await flush(answer({ inside: 4 })); // 4 vs 2.6: within the margin of 2
    expect(text('.usual .compare')).toBe('About as usual');
  });

  it('says "Less busy than usual"', async () => {
    await flush(answer({ inside: 12, updatedAt: '2026-12-02T12:05:00Z' })); // Wednesday 13:05: 20 usual
    expect(text('.usual .compare')).toBe('Less busy than usual');
    expect(text('.usual .muted')).toBe('Wednesdays at 13:00 usually have 20 people inside.');
  });

  it('compares only when the gym is open and the forecast has data', async () => {
    await flush(answer({ open: false, inside: 0, updatedAt: '2026-12-02T21:30:00Z' }));
    expect(el.querySelector('.usual')).toBeNull(); // closed
  });

  it('does not compare in the first week (no forecast yet)', async () => {
    await flush(answer({}, 0));
    expect(el.querySelector('.usual')).toBeNull();
  });

  it('does not compare in an hour without a forecast value', async () => {
    // Open (the backend says so), but at 09:30 the forecast has no value
    await flush(answer({ updatedAt: '2026-12-02T08:30:00Z' }));
    expect(el.querySelector('.usual')).toBeNull();
  });

  it("marks the current hour in today's column", async () => {
    await flush(answer()); // Wednesday 14:05
    const now = el.querySelectorAll('td.now');
    expect(now.length).toBe(1);
    const row = now[0].closest('tr');
    expect(row?.querySelector('th')?.textContent?.trim()).toBe('14:00');
    expect(now[0].classList).toContain('today');
    expect(now[0].querySelector('.visually-hidden')?.textContent).toBe('(now)');
  });

  it('compares in Albanian and Macedonian too', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.use('sq');
    await flush(answer({ inside: 12 }));
    expect(text('.usual .compare')).toBe('Më e ngarkuar se zakonisht');
    expect(text('.usual .muted')).toBe('Të mërkurave në 14:00 zakonisht ka 3 persona brenda.');
    translate.use('mk');
    await fixture.whenStable();
    expect(text('.usual .compare')).toBe('Пополно од вообичаено');
    expect(text('.usual .muted')).toBe('Во среда во 14:00 обично има 3 луѓе внатре.');
  });

  // ---- The forecast table ----

  it('is a real table with a caption, weekday and hour headers', async () => {
    await flush(answer());
    const table = el.querySelector('table.heatmap');
    expect(table?.querySelector('caption')?.textContent).toContain(
      'Average number of people inside',
    );
    const days = [...table!.querySelectorAll('thead th[scope="col"]')].slice(1);
    expect(days.length).toBe(7);
    expect(days[0].querySelector('.visually-hidden')?.textContent).toBe('Monday'); // full name for screen readers
    expect(days[0].querySelector('[aria-hidden="true"]')?.textContent).toBe('Mon'); // short on screen
    const hours = [...table!.querySelectorAll('tbody th[scope="row"]')].map((th) =>
      th.textContent?.trim(),
    );
    expect(hours).toEqual([
      '10:00',
      '11:00',
      '12:00',
      '13:00',
      '14:00',
      '15:00',
      '16:00',
      '17:00',
      '18:00',
      '19:00',
      '20:00',
      '21:00',
    ]);
  });

  it('shows the numbers in the cells (not color only) and marks closed hours', async () => {
    await flush(answer());
    const row = (hour: string) =>
      [...el.querySelectorAll('tbody tr')].find(
        (tr) => tr.querySelector('th')?.textContent?.trim() === hour,
      )!;
    const cells = (hour: string) => [...row(hour).querySelectorAll('td')];

    expect(cells('13:00')[2].textContent?.trim()).toBe('20'); // Wednesday 13:00
    expect(cells('13:00')[2].classList).toContain('heat-2'); // 20 of 40: normal
    expect(cells('11:00')[2].textContent?.trim()).toBe('3'); // 3.4 → 3
    expect(cells('10:00')[6].classList).toContain('closed'); // Sunday 10:00
    expect(cells('10:00')[6].querySelector('.visually-hidden')?.textContent).toBe('Closed');
  });

  it("highlights today's column", async () => {
    await flush(answer());
    const wednesday = el.querySelectorAll('thead th')[3]; // [0] is the empty corner
    expect(wednesday.getAttribute('aria-current')).toBe('date');
    expect(wednesday.classList).toContain('today');
    expect(el.querySelectorAll('thead th[aria-current]').length).toBe(1);
    expect(
      [...el.querySelectorAll('tbody tr')].every((tr) =>
        tr.querySelectorAll('td')[2].classList.contains('today'),
      ),
    ).toBe(true);
  });

  it('shows the quietest time still to come today', async () => {
    await flush(answer()); // 14:05: from 14:00 on, 15:00 has 1.2 people
    expect(text('.quietest')).toBe('Quietest time today: 15:00');
  });

  it('explains the colors with the level words', async () => {
    await flush(answer());
    const legend = el.querySelector('.legend');
    expect(legend?.getAttribute('aria-label')).toBe('What the colors mean');
    expect(legend?.textContent).toContain('Quiet');
    expect(legend?.textContent).toContain('Very busy');
  });

  it('says there is not enough data in the first week', async () => {
    await flush(answer({}, 0));
    expect(el.textContent).toContain(
      'Not enough data yet, the forecast appears after the first week.',
    );
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('.quietest')).toBeNull();
    expect(text('.inside')).toBe('12 people inside'); // "right now" still works
  });

  it('works in Albanian and Macedonian', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.use('sq');
    await flush(answer({ open: false, inside: 0, updatedAt: '2026-12-02T21:30:00Z' }));
    expect(text('.inside')).toBe('Mbyllur tani');
    expect(text('.opens')).toBe('Hapet nesër në 10:00');

    translate.use('mk');
    await fixture.whenStable();
    expect(text('.opens')).toBe('Се отвора утре во 10:00');
    expect(el.querySelector('thead th .visually-hidden')?.textContent).toBe('Час');
  });
});

describe('BusyPage: "Tell me when it\'s quiet"', () => {
  let fixture: ComponentFixture<BusyPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  // Like a real browser: the answer also changes Notification.permission
  const requestPermission = vi.fn(async () => {
    (Notification as unknown as { permission: string }).permission = 'granted';
    return 'granted';
  });
  const sent: string[] = [];

  // Now: 18:15 in Skopje. A fake Notification that the member allows.
  beforeEach(async () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'Date'],
      now: Date.parse('2026-12-03T17:15:00Z'),
    });
    localStorage.clear();
    sent.length = 0;
    requestPermission.mockClear(); // (keeps the "allow" answer above)
    vi.stubGlobal(
      'Notification',
      Object.assign(
        class {
          constructor(title: string) {
            sent.push(title);
          }
        },
        { permission: 'default', requestPermission },
      ),
    );
    TestBed.configureTestingModule({
      imports: [BusyPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
    backend.match(BUSY_URL); // the page's own "right now" requests: tested above
    backend.verify();
  });

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(BusyPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  // Answer every open /api/busy request (the page's and the watcher's)
  async function answerAll(inside: number, open = true): Promise<void> {
    backend
      .match(BUSY_URL)
      .forEach((r) => r.flush(answer({ inside, open, updatedAt: new Date().toISOString() })));
    await fixture.whenStable();
  }

  const section = () => el.querySelector('.watch') as HTMLElement;
  const text = () => section().textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string) =>
    [...section().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === label,
    ) as HTMLButtonElement;
  async function click(label: string): Promise<void> {
    button(label).click();
    await fixture.whenStable();
    await Promise.resolve(); // the permission question is async
    await fixture.whenStable();
  }

  it('offers 1, 2 or 4 hours and the button, without asking anything on page load', async () => {
    await render();
    expect(section().querySelector('legend')?.textContent).toContain('Watch for the next');
    const radios = [...section().querySelectorAll('input[type="radio"]')] as HTMLInputElement[];
    expect(radios.map((r) => r.parentElement?.textContent?.trim())).toEqual([
      '1 hour',
      '2 hours',
      '4 hours',
    ]);
    expect(radios[1].checked).toBe(true); // 2 hours at first
    expect(button("Tell me when it's quiet")).toBeTruthy();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('shows "Watching until …" and a Stop button while watching', async () => {
    await render();
    const oneHour = section().querySelector('input[value="1"]') as HTMLInputElement;
    oneHour.checked = true;
    oneHour.dispatchEvent(new Event('change'));
    await click("Tell me when it's quiet");
    expect(requestPermission).toHaveBeenCalledTimes(1); // asked only now, after the click
    expect(section().querySelector('[role="status"]')?.textContent).toContain(
      'Watching until 19:15.',
    );
    expect(button('Stop watching')).toBeTruthy();

    await click('Stop watching');
    expect(button("Tell me when it's quiet")).toBeTruthy(); // back to the choices
  });

  it('shows the banner (and sends the notification) when it is quiet', async () => {
    await render();
    await click("Tell me when it's quiet");
    await answerAll(6);
    expect(sent).toEqual(['Empire Gym is quiet now: 6 people inside 💪']);
    const banner = section().querySelector('[role="alert"]');
    expect(banner?.textContent).toContain('Empire Gym is quiet now: 6 people inside 💪');
    await click('Got it');
    expect(section().querySelector('[role="alert"]')).toBeNull();
  });

  it('explains how to allow blocked notifications, and still watches', async () => {
    // The member clicks "Block" when the browser asks
    requestPermission.mockImplementationOnce(async () => {
      (Notification as unknown as { permission: string }).permission = 'denied';
      return 'denied';
    });
    await render();
    await click("Tell me when it's quiet");
    expect(text()).toContain('Notifications are blocked for this site.');
    expect(text()).toContain('Watching until 20:15.');
  });

  it('says when no quiet moment came in time', async () => {
    localStorage.setItem(
      'empire-desk.quiet-watch',
      JSON.stringify({ until: Date.now() - 1000, hours: 2, owner: 'guest' }),
    );
    await render();
    expect(text()).toContain('No quiet moment in the last 2 hours.');
    expect(button("Tell me when it's quiet")).toBeTruthy(); // can start again
  });

  it('works in Albanian and Macedonian', async () => {
    TestBed.inject(TranslateService).use('sq');
    await render();
    expect(button('Më njofto kur të jetë e qetë')).toBeTruthy();
    TestBed.inject(TranslateService).use('mk');
    await fixture.whenStable();
    expect(button('Кажи ми кога е мирно')).toBeTruthy();
    expect(text()).toContain('4 часа');
  });
});
