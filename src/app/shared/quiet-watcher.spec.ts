import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { environment } from '../../environments/environment';
import { provideTestTranslations } from '../../testing/translations';
import { AuthService } from './auth.service';
import { QuietWatcher, WATCH_CHECK_MS } from './quiet-watcher';

const BUSY_URL = `${environment.apiUrl}/api/busy`;
const STORAGE_KEY = 'empire-desk.quiet-watch';
const NOW = Date.parse('2026-12-03T17:15:00Z'); // 18:15 in Skopje
const ELIRA = 'elira.shala@empire-desk.test';
const DRITON = 'driton.hoxha@empire-desk.test';

// Who is logged in for the fake AuthService (null = logged out)
let loggedInEmail: string | null = null;
const fakeAuth = { user: () => (loggedInEmail ? { email: loggedInEmail } : null) };

// Put a watch in localStorage, as if it was saved before a page reload
function saveWatch(watch: object): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(watch));
}

// A fake browser Notification: remembers what was sent and what the "Allow?" answer is
class FakeNotification {
  static permission: string = 'default';
  static answer: string = 'granted'; // what the member clicks when asked
  static requestPermission = vi.fn(async () => {
    FakeNotification.permission = FakeNotification.answer;
    return FakeNotification.answer;
  });
  static sent: { title: string; options?: NotificationOptions }[] = [];
  constructor(title: string, options?: NotificationOptions) {
    FakeNotification.sent.push({ title, options });
  }
}

describe('QuietWatcher', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: NOW });
    localStorage.clear();
    loggedInEmail = null;
    FakeNotification.permission = 'default';
    FakeNotification.answer = 'granted';
    FakeNotification.requestPermission.mockClear();
    FakeNotification.sent = [];
    vi.stubGlobal('Notification', FakeNotification);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestTranslations(),
        { provide: AuthService, useValue: fakeAuth },
        QuietWatcher,
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Title).setTitle('How busy · Empire Desk');
  });

  afterEach(() => {
    TestBed.resetTestingModule(); // destroys the watcher (stops its timer)
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  // The answer of GET /api/busy, with only "now" mattering here
  function busy(inside: number, open = true) {
    return {
      now: { inside, capacity: 40, open, updatedAt: new Date().toISOString() },
      forecast: {},
      weeksUsed: 0,
      hours: {},
    };
  }

  function answerBusy(inside: number, open = true): void {
    backend.expectOne(BUSY_URL).flush(busy(inside, open));
  }

  // One minute passes (the next check runs)
  function aMinuteLater(): void {
    vi.advanceTimersByTime(WATCH_CHECK_MS);
  }

  it('never asks for permission and never checks when the page just opens', () => {
    TestBed.inject(QuietWatcher);
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
    backend.expectNone(BUSY_URL);
  });

  it('asks for permission when the button is pressed, then checks at once and saves the watch', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1);
    expect(watcher.notify()).toBe('on');
    expect(watcher.watch()).toEqual({ until: NOW + 2 * 60 * 60 * 1000, hours: 2, owner: 'guest' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(watcher.watch());
    backend.expectOne(BUSY_URL); // checked right away
  });

  it('sends ONE notification when it is open and quiet, shows the banner, then stops', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    answerBusy(6);
    expect(FakeNotification.sent).toEqual([
      {
        title: 'Empire Gym is quiet now: 6 people inside 💪',
        options: { icon: 'empire-logo-icon.png', tag: 'empire-quiet' },
      },
    ]);
    expect(watcher.found()).toBe(6); // the banner
    expect(watcher.watch()).toBeNull(); // stopped
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    aMinuteLater();
    backend.expectNone(BUSY_URL); // no more checks
  });

  it('keeps checking every minute while it is busy, and while the gym is closed', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(4);
    answerBusy(20); // normal
    aMinuteLater();
    answerBusy(2, false); // closed (few people, but closed): keep waiting
    aMinuteLater();
    expect(FakeNotification.sent).toEqual([]);
    expect(watcher.watch()).not.toBeNull();
    answerBusy(3); // open and quiet
    expect(FakeNotification.sent.length).toBe(1);
    expect(FakeNotification.sent[0].title).toBe('Empire Gym is quiet now: 3 people inside 💪');
  });

  it('says "1 person"', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(1);
    answerBusy(1);
    expect(FakeNotification.sent[0].title).toBe('Empire Gym is quiet now: 1 person inside 💪');
    expect(watcher.found()).toBe(1);
  });

  it('stops when the time runs out and says so', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(1);
    answerBusy(30);
    for (let minute = 1; minute < 60; minute++) {
      aMinuteLater();
      answerBusy(30); // never quiet
    }
    aMinuteLater(); // 60 minutes: the hour is over
    backend.expectNone(BUSY_URL);
    expect(watcher.watch()).toBeNull();
    expect(watcher.expired()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('"Stop watching" stops the checks and forgets the watch', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    answerBusy(30);
    watcher.stop();
    aMinuteLater();
    backend.expectNone(BUSY_URL);
    expect(watcher.watch()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('when notifications are blocked: still watches, and uses the tab title', async () => {
    FakeNotification.answer = 'denied'; // the member says no
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    expect(watcher.notify()).toBe('blocked');
    expect(watcher.watch()).not.toBeNull(); // watching anyway
    answerBusy(6);
    expect(FakeNotification.sent).toEqual([]);
    expect(watcher.found()).toBe(6);
    expect(TestBed.inject(Title).getTitle()).toBe('(Quiet!) How busy · Empire Desk');

    watcher.dismiss(); // "Got it"
    expect(TestBed.inject(Title).getTitle()).toBe('How busy · Empire Desk');
  });

  it('keeps "(Quiet!)" when the page title is changed again afterwards', async () => {
    FakeNotification.answer = 'denied';
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    answerBusy(6);
    const title = TestBed.inject(Title);
    title.setTitle('Sa plot është · Empire Desk'); // e.g. the language changed
    await Promise.resolve(); // the MutationObserver runs after the change
    expect(title.getTitle()).toBe('(Quiet!) Sa plot është · Empire Desk');

    watcher.dismiss(); // only our prefix goes away
    expect(title.getTitle()).toBe('Sa plot është · Empire Desk');
  });

  it('does not ask again when the member already said no before', async () => {
    FakeNotification.permission = 'denied';
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
    expect(watcher.notify()).toBe('blocked');
    backend.expectOne(BUSY_URL);
  });

  it('works in a browser without notifications', async () => {
    vi.stubGlobal('Notification', undefined);
    const watcher = TestBed.inject(QuietWatcher);
    expect(watcher.notify()).toBe('unsupported');
    await watcher.start(2);
    answerBusy(4);
    expect(watcher.found()).toBe(4);
    expect(TestBed.inject(Title).getTitle()).toBe('(Quiet!) How busy · Empire Desk');
  });

  it('goes on with a saved watch after a page reload', () => {
    saveWatch({ until: NOW + 30 * 60 * 1000, hours: 1, owner: 'guest' });
    const watcher = TestBed.inject(QuietWatcher);
    expect(watcher.watch()).toEqual({ until: NOW + 30 * 60 * 1000, hours: 1, owner: 'guest' });
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled(); // no question on page load
    backend.expectOne(BUSY_URL); // checks at once
  });

  it('says the time ran out when the saved watch ended while the page was closed', () => {
    saveWatch({ until: NOW - 1000, hours: 2, owner: 'guest' });
    const watcher = TestBed.inject(QuietWatcher);
    expect(watcher.watch()).toBeNull();
    expect(watcher.expired()).toBe(2);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    backend.expectNone(BUSY_URL);
  });

  it('saves who started the watch', async () => {
    loggedInEmail = ELIRA;
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).owner).toBe(ELIRA);
  });

  it('goes on with your own watch when you come back', () => {
    loggedInEmail = ELIRA;
    saveWatch({ until: NOW + 30 * 60 * 1000, hours: 1, owner: ELIRA });
    expect(TestBed.inject(QuietWatcher).watch()).not.toBeNull();
    backend.expectOne(BUSY_URL);
  });

  // A saved watch of `owner`, and now `now` opens /busy (null = logged out)
  it.each([
    { case: 'another account', owner: ELIRA, now: DRITON },
    { case: "a guest's watch after someone logs in", owner: 'guest', now: ELIRA },
    { case: "a member's watch after logout", owner: ELIRA, now: null },
  ])("forgets someone else's watch: $case", ({ owner, now }) => {
    loggedInEmail = now;
    saveWatch({ until: NOW + 30 * 60 * 1000, hours: 1, owner });
    const watcher = TestBed.inject(QuietWatcher);
    expect(watcher.watch()).toBeNull(); // no "Watching until …"
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull(); // and it's gone
    backend.expectNone(BUSY_URL); // no checks for them
  });

  it('does not say "ran out" for someone else\'s old watch', () => {
    loggedInEmail = DRITON;
    saveWatch({ until: NOW - 1000, hours: 2, owner: ELIRA });
    expect(TestBed.inject(QuietWatcher).expired()).toBeNull();
  });

  it('ignores a watch saved by an older app version (no owner)', () => {
    saveWatch({ until: NOW + 30 * 60 * 1000, hours: 1 });
    expect(TestBed.inject(QuietWatcher).watch()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    backend.expectNone(BUSY_URL);
  });

  it('still works when localStorage is not allowed', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    expect(watcher.watch()).not.toBeNull();
    answerBusy(6);
    expect(watcher.found()).toBe(6);
  });

  it('tries again next minute when a check fails', async () => {
    const watcher = TestBed.inject(QuietWatcher);
    await watcher.start(2);
    backend.expectOne(BUSY_URL).error(new ProgressEvent('error'));
    expect(watcher.watch()).not.toBeNull();
    aMinuteLater();
    answerBusy(5);
    expect(watcher.found()).toBe(5);
  });
});
