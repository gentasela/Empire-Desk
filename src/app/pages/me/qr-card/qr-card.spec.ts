import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../../../environments/environment';
import { provideTestTranslations } from '../../../../testing/translations';
import { CHECKED_IN_MS, CHECKIN_POLL_MS, QrCard } from './qr-card';

const QR_URL = `${environment.apiUrl}/api/me/qr`;
const LATEST_URL = `${environment.apiUrl}/api/me/checkins/latest`;
const CODE = 'ED1.12.60000000.Xk3v9QmB0aZ7c1LpR2sT4w';

describe('QrCard', () => {
  let fixture: ComponentFixture<QrCard>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  let blockedCodes: string[]; // what (blocked) sent to /me

  // Only setInterval and Date are fake: Angular's own drawing uses setTimeout,
  // which stays real, so fixture.whenStable() keeps working.
  beforeEach(async () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'Date'],
      now: Date.parse('2026-12-01T12:00:10Z'),
    });
    TestBed.configureTestingModule({
      imports: [QrCard],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(QrCard);
    fixture.componentRef.setInput('name', 'John Parker');
    blockedCodes = [];
    fixture.componentInstance.blocked.subscribe((code) => blockedCodes.push(code));
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy(); // stops the timer
    vi.useRealTimers();
    setVisibility('visible');
    backend.match(LATEST_URL); // the "was I checked in?" questions in the background: not tested here
    backend.verify();
  });

  // An answer from the backend; the server clock is "now" unless a test says otherwise
  function answer(expiresAt: string, serverTime = new Date(Date.now()).toISOString()) {
    return { code: CODE, expiresAt, serverTime };
  }

  async function flush(body: object): Promise<void> {
    backend.expectOne(QR_URL).flush(body);
    await fixture.whenStable();
  }

  // Let time pass (the 250 ms ticks run), then let Angular draw
  async function wait(ms: number): Promise<void> {
    vi.advanceTimersByTime(ms);
    await fixture.whenStable();
  }

  function setVisibility(state: 'visible' | 'hidden'): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  const qr = () => el.querySelector('svg.qr');
  const seconds = () => el.querySelector('.ring text')?.textContent?.trim();

  it('shows "Loading…", then the QR with a text alternative and the name', async () => {
    expect(el.textContent).toContain('Loading your card…');
    await flush(answer('2026-12-01T12:00:30Z'));

    expect(qr()?.getAttribute('role')).toBe('img');
    expect(qr()?.getAttribute('aria-label')).toBe(
      'Check-in code for John Parker. Show it to the front desk tablet. It changes every 30 seconds.',
    );
    expect(qr()?.querySelector('path')?.getAttribute('d')).toMatch(/^M\d+ \d+h1v1h-1z/); // real squares
    expect(qr()?.getAttribute('viewBox')).toBe('0 0 37 37'); // 29 squares + 2 × 4 quiet zone
    expect(qr()?.querySelector('rect')?.getAttribute('fill')).toBe('#ffffff'); // white, also in dark mode
    expect(el.querySelector('.qr-name')?.textContent).toContain('John Parker');
  });

  it('counts down with the server clock, not the phone clock', async () => {
    // The phone is 5 seconds behind: it thinks 12:00:10, the server says 12:00:15
    await flush(answer('2026-12-01T12:00:30Z', '2026-12-01T12:00:15Z'));
    expect(seconds()).toBe('15'); // 30 − 15, not 30 − 10

    await wait(5000);
    expect(seconds()).toBe('10');
    expect(el.querySelector('.clock')?.textContent).toBe('13:00:20'); // Skopje time, with seconds
  });

  it('hides the countdown and clock from screen readers', async () => {
    await flush(answer('2026-12-01T12:00:30Z'));
    expect(el.querySelector('.live')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('gets the next code when the window ends', async () => {
    await flush(answer('2026-12-01T12:00:30Z'));
    await wait(19_000); // 12:00:29: still the same window
    expect(backend.match(QR_URL).length).toBe(0);

    await wait(1000); // 12:00:30: the window ended
    await flush(answer('2026-12-01T12:01:00Z'));
    expect(seconds()).toBe('30');
    expect(qr()).toBeTruthy();
  });

  it('keeps the old code visible while the next one loads (the desk still accepts it)', async () => {
    await flush(answer('2026-12-01T12:00:30Z'));
    await wait(20_000);
    backend.expectOne(QR_URL); // asked, no answer yet
    expect(qr()).toBeTruthy();
    backend.match(QR_URL); // forget it, so verify() passes
  });

  it('hides the QR and offers "Try again" when the next code fails', async () => {
    await flush(answer('2026-12-01T12:00:30Z'));
    await wait(20_000);
    backend.expectOne(QR_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(qr()).toBeNull(); // never show a code that wasn't renewed
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Can't load your card.");

    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await fixture.whenStable();
    await flush(answer('2026-12-01T12:01:00Z'));
    expect(qr()).toBeTruthy();
  });

  it('tells /me when the backend refuses with a code', async () => {
    backend
      .expectOne(QR_URL)
      .flush({ status: 403, code: 'QR_FROZEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(blockedCodes).toEqual(['QR_FROZEN']);
  });

  it('pauses while the tab is hidden and gets a fresh code when it is back', async () => {
    await flush(answer('2026-12-01T12:00:30Z'));

    setVisibility('hidden');
    await wait(60_000); // a minute in the background
    expect(backend.match(QR_URL).length).toBe(0); // no requests while hidden

    setVisibility('visible');
    await fixture.whenStable();
    expect(el.textContent).toContain('Loading your card…'); // the old code is not shown again
    await flush(answer('2026-12-01T12:01:30Z'));
    expect(qr()).toBeTruthy();
  });

  // ---- "✓ Checked in" and "You're in" ----
  // The card opens at 12:00:10 UTC = 13:00:10 in Skopje.

  // Answer the next "was I checked in?" question. canCheckInAgainAt = 2 hours later, like the backend.
  async function latest(checkedInAt: string | null): Promise<void> {
    const body = checkedInAt
      ? {
          checkedInAt,
          method: 'QR',
          canCheckInAgainAt: new Date(Date.parse(checkedInAt) + 2 * 60 * 60 * 1000).toISOString(),
        }
      : null;
    backend
      .expectOne(LATEST_URL)
      .flush(body, checkedInAt ? {} : { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
  }

  const overlay = () => el.querySelector('.checked-in');
  const youAreIn = () => el.querySelector('.you-are-in');
  const showCodeButton = () => youAreIn()?.querySelector('button') as HTMLButtonElement | undefined;

  // The usual start: no check-in yet, then the code
  async function openWithoutCheckIn(): Promise<void> {
    await latest(null);
    await flush(answer('2026-12-01T12:00:30Z'));
  }

  it('asks at once when the card opens', () => {
    backend.expectOne(LATEST_URL); // before the code has even arrived
    backend.expectOne(QR_URL); // (the code's request, not answered in this test)
  });

  it('shows "You\'re in" at once when the last check-in is less than 2 hours old', async () => {
    await latest('2026-12-01T11:30:00Z'); // 12:30 in Skopje, before /me was opened
    await flush(answer('2026-12-01T12:00:30Z'));
    expect(overlay()).toBeNull(); // not celebrated again: it's old news
    expect(youAreIn()?.textContent).toContain('Checked in at 12:30');
    expect(youAreIn()?.textContent).toContain('Have a good workout!');
    expect(youAreIn()?.querySelector('.in-check')?.getAttribute('aria-hidden')).toBe('true');
    expect(showCodeButton()?.textContent?.trim()).toBe('Show my code');
    expect(qr()).toBeNull(); // no code while "in"
  });

  it('shows the QR when the last check-in is older than 2 hours', async () => {
    await latest('2026-12-01T09:00:00Z');
    await flush(answer('2026-12-01T12:00:30Z'));
    expect(youAreIn()).toBeNull();
    expect(qr()).toBeTruthy();
  });

  it('shows the QR when there is no check-in yet (204)', async () => {
    await openWithoutCheckIn();
    expect(youAreIn()).toBeNull();
    expect(overlay()).toBeNull();
    expect(qr()).toBeTruthy();
  });

  it('celebrates a new check-in for 5 seconds (announced once), then shows "You\'re in"', async () => {
    await openWithoutCheckIn();
    await wait(CHECKIN_POLL_MS);
    await latest('2026-12-01T12:00:12Z'); // scanned at the desk (13:00:12 in Skopje)

    const status = el.querySelector('.checked-in-slot');
    expect(status?.getAttribute('role')).toBe('status'); // screen readers read it by themselves
    expect(overlay()?.textContent).toContain('Checked in at 13:00');
    expect(overlay()?.textContent).toContain('Have a good workout!');
    expect(overlay()?.querySelector('.check')?.getAttribute('aria-hidden')).toBe('true'); // ✓ is decoration

    await wait(CHECKED_IN_MS - 250);
    backend.match(LATEST_URL).forEach((r) =>
      r.flush({
        checkedInAt: '2026-12-01T12:00:12Z',
        method: 'QR',
        canCheckInAgainAt: '2026-12-01T14:00:12Z',
      }),
    );
    await fixture.whenStable();
    expect(overlay()).toBeTruthy(); // still shown, and the same check-in doesn't start it again
    await wait(250);
    expect(overlay()).toBeNull(); // the green overlay is gone…
    expect(youAreIn()?.textContent).toContain('Checked in at 13:00'); // …and the calm state stays
    expect(qr()).toBeNull();
  });

  it('"Show my code" brings the QR back and keeps the keyboard focus on the card', async () => {
    await latest('2026-12-01T11:30:00Z');
    await flush(answer('2026-12-01T12:00:30Z'));
    showCodeButton()!.click();
    await fixture.whenStable();
    expect(qr()).toBeTruthy();
    expect(youAreIn()).toBeNull();
    expect(document.activeElement?.id).toBe('qr-title');

    // The next answers are the same check-in: the code stays
    await wait(CHECKIN_POLL_MS);
    await latest('2026-12-01T11:30:00Z');
    expect(qr()).toBeTruthy();
  });

  it('brings the QR back by itself after 2 hours', async () => {
    // Checked in 2 hours minus 10 seconds ago: "in" for 10 more seconds
    await latest('2026-12-01T10:00:20Z');
    await flush(answer('2026-12-01T12:00:30Z'));
    expect(youAreIn()).toBeTruthy();
    await wait(9_750);
    expect(youAreIn()).toBeTruthy();
    await wait(250); // 12:00:20: exactly 2 hours after the check-in
    expect(youAreIn()).toBeNull();
    expect(qr()).toBeTruthy();
  });

  it('shows it in Albanian and Macedonian too', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.use('sq');
    await latest('2026-12-01T11:30:00Z');
    await flush(answer('2026-12-01T12:00:30Z'));
    expect(youAreIn()?.textContent).toContain('Hyrja u regjistrua në 12:30');
    expect(showCodeButton()?.textContent?.trim()).toBe('Shfaq kodin tim');
    translate.use('mk');
    await fixture.whenStable();
    expect(youAreIn()?.textContent).toContain('Пријавено во 12:30');
    expect(showCodeButton()?.textContent?.trim()).toBe('Покажи го мојот код');
  });

  it('asks one question at a time', async () => {
    await flush(answer('2026-12-01T12:00:30Z'));
    await wait(CHECKIN_POLL_MS * 3); // three turns, the first question still has no answer
    expect(backend.match(LATEST_URL).length).toBe(1);
  });

  it('stops asking while the tab is hidden', async () => {
    await openWithoutCheckIn();
    setVisibility('hidden');
    await wait(CHECKIN_POLL_MS * 5);
    expect(backend.match(LATEST_URL).length).toBe(0);
  });

  it('keeps asking after a failed question (the QR still works)', async () => {
    await openWithoutCheckIn();
    await wait(CHECKIN_POLL_MS);
    backend.expectOne(LATEST_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(qr()).toBeTruthy();
    await wait(CHECKIN_POLL_MS);
    backend.expectOne(LATEST_URL); // asked again
  });
});

describe('QrCard and the Wake Lock API', () => {
  afterEach(() => {
    // Remove the fake wake lock again
    delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
  });

  function render() {
    TestBed.configureTestingModule({
      imports: [QrCard],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    const fixture = TestBed.createComponent(QrCard);
    fixture.componentRef.setInput('name', 'John Parker');
    TestBed.inject(HttpTestingController).match(QR_URL); // not needed here
    return fixture;
  }

  it('asks to keep the screen on when the browser can', () => {
    const request = vi.fn().mockResolvedValue({ release: vi.fn().mockResolvedValue(undefined) });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    render().destroy();
    expect(request).toHaveBeenCalledWith('screen');
  });

  it('works without it (older browsers)', () => {
    expect(() => render().destroy()).not.toThrow();
  });
});
