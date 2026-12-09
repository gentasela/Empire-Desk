import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { wakeUpInterceptor } from './wake-up.interceptor';
import { WAKE_UP_NOTE_AFTER_MS, WakeUpService } from './wake-up.service';

const INFO_URL = `${environment.apiUrl}/api/info`;

describe('wakeUpInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController; // the fake server
  let wakeUp: WakeUpService;

  beforeEach(() => {
    vi.useFakeTimers(); // we move the clock ourselves
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([wakeUpInterceptor])), // same as the app
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    wakeUp = TestBed.inject(WakeUpService);
  });

  afterEach(() => vi.useRealTimers());

  it('says nothing when the answer comes quickly', () => {
    http.get(INFO_URL).subscribe();
    vi.advanceTimersByTime(WAKE_UP_NOTE_AFTER_MS - 1); // just under 5 s
    expect(wakeUp.wakingUp()).toBe(false);

    backend.expectOne(INFO_URL).flush({});
    vi.advanceTimersByTime(WAKE_UP_NOTE_AFTER_MS); // the old clock must not fire anymore
    expect(wakeUp.wakingUp()).toBe(false);
  });

  it('shows the note after 5 s and hides it when the answer comes', () => {
    http.get(INFO_URL).subscribe();
    vi.advanceTimersByTime(WAKE_UP_NOTE_AFTER_MS);
    expect(wakeUp.wakingUp()).toBe(true);

    backend.expectOne(INFO_URL).flush({});
    expect(wakeUp.wakingUp()).toBe(false);
  });

  it('never stops a slow request: it still gets its answer after a minute', () => {
    let answer: unknown = null;
    http.get(INFO_URL).subscribe((a) => (answer = a));
    vi.advanceTimersByTime(60_000); // a whole minute
    const request = backend.expectOne(INFO_URL);
    expect(request.cancelled).toBe(false); // still waiting, not given up

    request.flush({ demoMode: true });
    expect(answer).toEqual({ demoMode: true });
  });

  it('hides the note on an error too', () => {
    http.get(INFO_URL).subscribe({ error: () => undefined });
    vi.advanceTimersByTime(WAKE_UP_NOTE_AFTER_MS);
    backend.expectOne(INFO_URL).flush('', { status: 502, statusText: 'Bad Gateway' });
    expect(wakeUp.wakingUp()).toBe(false);
  });

  it('keeps the note until the LAST slow request ends, also when one is cancelled', () => {
    const first = http.get(INFO_URL).subscribe();
    http.get(`${environment.apiUrl}/api/busy`).subscribe();
    vi.advanceTimersByTime(WAKE_UP_NOTE_AFTER_MS);

    first.unsubscribe(); // the screen went away
    expect(wakeUp.wakingUp()).toBe(true); // /api/busy is still waiting

    backend.expectOne(`${environment.apiUrl}/api/busy`).flush({});
    expect(wakeUp.wakingUp()).toBe(false);
  });

  it('ignores requests that are not for our API (translation files)', () => {
    http.get('/i18n/en.json').subscribe();
    vi.advanceTimersByTime(WAKE_UP_NOTE_AFTER_MS);
    expect(wakeUp.wakingUp()).toBe(false);
    backend.expectOne('/i18n/en.json').flush({});
  });
});
