import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { provideTestTranslations } from '../../../../testing/translations';
import { QrCard } from './qr-card';

const QR_URL = `${environment.apiUrl}/api/me/qr`;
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
