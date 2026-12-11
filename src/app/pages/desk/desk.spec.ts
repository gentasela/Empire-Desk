import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../../environments/environment';
import { FakeCamera, provideFakeCamera } from '../../../testing/camera';
import { provideTestTranslations } from '../../../testing/translations';
import { CheckInAnswer, RESULT_MS } from '../../logic/checkin';
import { Member } from '../../shared/members.service';
import { DeskPage } from './desk';
import { Scanner } from './scanner/scanner';

const CHECKIN_URL = `${environment.apiUrl}/api/checkins`;
const SEARCH_URL = `${environment.apiUrl}/api/members/search`;
const CODE = 'ED1.12.60000000.Xk3v9QmB0aZ7c1LpR2sT4w';

// What the backend answers for a good check-in
const WELCOME: CheckInAnswer = {
  checkInId: 1,
  memberId: 12,
  fullName: 'Arta Berisha',
  initials: 'AB',
  membershipStatus: 'ACTIVE',
  endDate: '2027-02-28',
  daysLeft: 88,
  checkedInAt: '2026-12-02T17:05:00Z',
};

const DAVID: Member = {
  id: 15,
  fullName: 'David Turner',
  email: 'david.turner@empire-desk.test',
  phoneNumber: null,
  photoUrl: null,
  createdAt: null,
  currentMembershipStatus: 'ACTIVE',
  membershipEndDate: '2027-01-31',
  frozenUntil: null,
  hasLogin: false,
};

describe('DeskPage', () => {
  let fixture: ComponentFixture<DeskPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    // Fake time: the 3-second result and Date.now() (for "ignore the same code")
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'Date'],
      now: Date.parse('2026-12-02T17:10:00Z'), // 18:10 in Skopje
    });
    TestBed.configureTestingModule({
      imports: [DeskPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestTranslations(),
        provideFakeCamera(new FakeCamera()), // no real camera in tests
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DeskPage);
    el = fixture.nativeElement;
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    backend.verify(); // no request left unanswered or unexpected
  });

  async function settle(ms = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  }

  // Pretend the camera saw a code
  async function scan(code = CODE): Promise<void> {
    fixture.debugElement.query(By.directive(Scanner)).componentInstance.scanned.emit(code);
    await settle();
  }

  // Answer the check-in request with an error
  async function refuse(status: number, body: object): Promise<void> {
    backend.expectOne(CHECKIN_URL).flush(body, { status, statusText: 'Refused' });
    await settle();
  }

  const result = () => el.querySelector('.result');
  const headline = () => el.querySelector('.headline')?.textContent?.trim();
  const recentItems = () => [...el.querySelectorAll('.recent li')].map((li) => li.textContent);

  it('sends a scanned code and shows a green welcome with initials, status and days left', async () => {
    await scan();
    const request = backend.expectOne(CHECKIN_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code: CODE });
    expect(el.textContent).toContain('Checking…');

    request.flush(WELCOME);
    await settle();
    expect(result()?.classList).toContain('result-success');
    expect(headline()).toBe('Welcome, Arta Berisha');
    expect(el.querySelector('.initials')?.textContent).toBe('AB');
    expect(result()?.textContent).toContain('Active');
    expect(result()?.textContent).toContain('88 days left');
  });

  it('is amber with the earlier time when the member is already in', async () => {
    await scan();
    await refuse(409, {
      code: 'ALREADY_CHECKED_IN',
      details: { memberId: 12, fullName: 'Arta Berisha', checkedInAt: '2026-12-02T17:05:00Z' },
    });
    expect(result()?.classList).toContain('result-warning');
    expect(headline()).toBe('Already checked in at 18:05');
    expect(el.querySelector('.who')?.textContent).toBe('Arta Berisha');
  });

  it('is red with the reason and the name when the membership is frozen', async () => {
    await scan();
    await refuse(403, {
      code: 'MEMBERSHIP_FROZEN',
      details: { memberId: 12, fullName: 'Arta Berisha' },
    });
    expect(result()?.classList).toContain('result-danger');
    expect(headline()).toBe('Membership is frozen');
    expect(el.querySelector('.who')?.textContent).toBe('Arta Berisha');
    expect(el.querySelector('.initials')?.textContent).toBe('AB');
  });

  it('is red without a name for an old QR code', async () => {
    await scan();
    await refuse(400, { code: 'QR_EXPIRED' });
    expect(headline()).toBe('This QR code is too old. Open the card again.');
    expect(el.querySelector('.who')).toBeNull();
    expect(el.querySelector('.initials')).toBeNull();
  });

  it('says so when the server cannot be reached', async () => {
    await scan();
    backend.expectOne(CHECKIN_URL).error(new ProgressEvent('error'));
    await settle();
    expect(headline()).toBe("Can't reach the server, try again.");
  });

  it('shows the result in Albanian and Macedonian too', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.use('sq');
    await scan();
    backend.expectOne(CHECKIN_URL).flush(WELCOME);
    await settle();
    expect(headline()).toBe('Mirë se erdhe, Arta Berisha');

    translate.use('mk');
    await settle();
    expect(headline()).toBe('Добредојде, Arta Berisha');
  });

  it('reads every result out loud for screen readers', async () => {
    expect(el.querySelector('.overlay-slot')?.getAttribute('aria-live')).toBe('assertive');
  });

  it('never sends two requests at once, and ignores the same code many times a second', async () => {
    await scan();
    await scan(); // same code again, a moment later
    await scan('ED1.15.60000000.other'); // another member while the first one is running
    backend.expectOne(CHECKIN_URL); // only ONE request
    backend.match(CHECKIN_URL); // (forget it, so verify() passes)
  });

  it('hides the result after 3 seconds and scans again, but ignores the same code still held there', async () => {
    await scan();
    backend.expectOne(CHECKIN_URL).flush(WELCOME);
    await settle();

    await settle(RESULT_MS - 1);
    expect(result()).toBeTruthy(); // still shown
    await settle(1);
    expect(result()).toBeNull(); // gone: ready for the next member

    await scan(); // the phone is still in front of the camera
    expect(backend.match(CHECKIN_URL).length).toBe(0); // not sent again

    await scan('ED1.15.60000000.other'); // the next member
    backend.expectOne(CHECKIN_URL).flush({ ...WELCOME, fullName: 'David Turner', initials: 'DT' });
    await settle();
    expect(headline()).toBe('Welcome, David Turner');
  });

  it('"Scan next" hides the result at once', async () => {
    await scan();
    backend.expectOne(CHECKIN_URL).flush(WELCOME);
    await settle();
    (el.querySelector('.next') as HTMLButtonElement).click();
    await settle();
    expect(result()).toBeNull();
  });

  it('checks a member in by name, with the same result screen', async () => {
    const input = el.querySelector('#manual-search') as HTMLInputElement;
    expect(el.querySelector('label[for="manual-search"]')?.textContent).toContain("Member's name");

    input.value = 'dav';
    input.dispatchEvent(new Event('input'));
    await settle(300); // the search waits until typing stops
    const search = backend.expectOne((r) => r.url === SEARCH_URL);
    expect(search.request.params.get('fullName')).toBe('dav');
    search.flush({ content: [DAVID], number: 0, totalPages: 1, totalElements: 1 });
    await settle();

    const button = el.querySelector('.results button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Check in David Turner');
    button.click();
    await settle();

    const checkIn = backend.expectOne(`${environment.apiUrl}/api/members/15/checkins`);
    expect(checkIn.request.method).toBe('POST');
    expect(button.disabled).toBe(true); // busy: no second request
    checkIn.flush({ ...WELCOME, memberId: 15, fullName: 'David Turner', initials: 'DT' });
    await settle();
    expect(headline()).toBe('Welcome, David Turner');
  });

  it('shows the search states: no match and error with "Try again"', async () => {
    const input = el.querySelector('#manual-search') as HTMLInputElement;
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    await settle(300);
    expect(el.textContent).toContain('Searching…');
    backend
      .expectOne((r) => r.url === SEARCH_URL)
      .flush({ content: [], number: 0, totalPages: 0, totalElements: 0 });
    await settle();
    expect(el.textContent).toContain('No member matches “zzz”.');

    input.value = 'arta';
    input.dispatchEvent(new Event('input'));
    await settle(300);
    backend.expectOne((r) => r.url === SEARCH_URL).error(new ProgressEvent('error'));
    await settle();
    const alert = el.querySelector('.manual [role="alert"]');
    expect(alert?.textContent).toContain("Couldn't load the members.");
    (alert?.querySelector('button') as HTMLButtonElement).click();
    backend.expectOne((r) => r.url === SEARCH_URL); // asked again
  });

  it('lists the results of this session, newest first', async () => {
    expect(el.querySelector('.recent')?.textContent).toContain('No check-ins yet.');

    await scan();
    backend.expectOne(CHECKIN_URL).flush(WELCOME);
    await settle(RESULT_MS);

    await scan('ED1.99.60000000.bad');
    await refuse(400, { code: 'QR_INVALID' });

    expect(recentItems().length).toBe(2);
    expect(recentItems()[0]).toContain('Unknown code');
    expect(recentItems()[0]).toContain('This is not an Empire QR code.');
    expect(recentItems()[1]).toContain('18:10');
    expect(recentItems()[1]).toContain('Arta Berisha');
    expect(recentItems()[1]).toContain('Checked in');
  });

  // ---- New member (a walk-in) ----

  it('adds a walk-in, then checks them in with "Check in now"', async () => {
    const newButton = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'New member',
    )!;
    expect(newButton.getAttribute('aria-expanded')).toBe('false');
    newButton.click();
    await settle();
    expect(newButton.getAttribute('aria-expanded')).toBe('true');

    const name = el.querySelector<HTMLInputElement>('#nm-name')!;
    name.value = 'David Turner';
    name.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('app-new-member button[type="submit"]')!.click();
    await settle();
    backend
      .expectOne((r) => r.method === 'POST' && r.url === `${environment.apiUrl}/api/members`)
      .flush(DAVID, { status: 201, statusText: 'Created' });
    await settle();

    expect(el.querySelector('app-new-member')).toBeNull(); // the form closed
    expect(el.querySelector('[role="status"] .added')?.textContent).toContain(
      'David Turner was added.',
    );

    const checkInNow = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Check in now',
    )!;
    checkInNow.click();
    await settle();
    backend
      .expectOne(`${environment.apiUrl}/api/members/15/checkins`)
      .flush({ ...WELCOME, memberId: 15, fullName: 'David Turner', initials: 'DT' });
    await settle();
    expect(headline()).toBe('Welcome, David Turner');
    expect(el.querySelector('.added')).toBeNull(); // the "added" message went away
  });
  // ---- Day pass ----

  it('sells a day pass to a guest: green result, "Guest" in the list, focus back on the button', async () => {
    const dayPassButton = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Day pass',
    )!;
    expect(dayPassButton.getAttribute('aria-expanded')).toBe('false');
    dayPassButton.click();
    await settle();
    expect(dayPassButton.getAttribute('aria-expanded')).toBe('true');
    // The app didn't load the price list in this test: the desk types the amount
    const amount = el.querySelector<HTMLInputElement>('#dp-amount')!;
    amount.value = '250';
    amount.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('app-day-pass button[type="submit"]')!.click();
    await settle();
    backend.expectOne(`${environment.apiUrl}/api/day-passes`).flush(
      {
        checkInId: 9,
        memberId: null,
        fullName: null,
        amountPaid: 250,
        checkedInAt: '2026-12-02T17:10:00Z',
      },
      { status: 201, statusText: 'Created' },
    );
    await settle();

    expect(el.querySelector('app-day-pass')).toBeNull(); // the form closed
    expect(result()?.classList).toContain('result-success');
    expect(headline()).toBe('Day pass · checked in');
    expect(el.querySelector('.who')?.textContent?.trim()).toBe('Guest');
    expect(recentItems()[0]).toContain('Guest');
    expect(recentItems()[0]).toContain('Day pass · checked in');
    expect(document.activeElement).toBe(dayPassButton);

    // Like a check-in: the camera waits until the result goes away
    await scan();
    await settle(RESULT_MS);
    // (the code seen while busy is sent once the desk is free and the camera sees it again)
    await scan();
    backend.expectOne(CHECKIN_URL).flush(WELCOME);
    await settle();
  });

  it('shows the name of a member who bought a day pass', async () => {
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Day pass')!.click();
    await settle();
    // Choose "Member", find Besnik, choose him
    el.querySelector<HTMLInputElement>('input[name="who"][value="member"]')!.click();
    await settle();
    const search = el.querySelector<HTMLInputElement>('#dp-search')!;
    search.value = 'Besnik';
    search.dispatchEvent(new Event('input'));
    await settle(300);
    backend
      .expectOne((r) => r.url === SEARCH_URL)
      .flush({
        content: [
          { ...DAVID, id: 21, fullName: 'Besnik Krasniqi', currentMembershipStatus: 'EXPIRED' },
        ],
      });
    await settle();
    el.querySelector<HTMLButtonElement>('app-day-pass .results button')!.click();
    await settle();
    const amount = el.querySelector<HTMLInputElement>('#dp-amount')!;
    amount.value = '250';
    amount.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('app-day-pass button[type="submit"]')!.click();
    await settle();
    backend.expectOne(`${environment.apiUrl}/api/day-passes`).flush({
      checkInId: 10,
      memberId: 21,
      fullName: 'Besnik Krasniqi',
      amountPaid: 250,
      checkedInAt: '2026-12-02T17:10:00Z',
    });
    await settle();

    expect(headline()).toBe('Day pass · checked in');
    expect(el.querySelector('.who')?.textContent?.trim()).toBe('Besnik Krasniqi');
    expect(el.querySelector('.initials')?.textContent).toBe('BK');
    expect(recentItems()[0]).toContain('Besnik Krasniqi');
  });
  it('says "(day pass)" when someone with a day pass is checked in again', async () => {
    await scan();
    await refuse(409, {
      code: 'ALREADY_CHECKED_IN',
      details: { fullName: 'Albana Jashari', checkedInAt: '2026-12-02T17:05:00Z', dayPass: true },
    });
    expect(result()?.classList).toContain('result-warning');
    expect(headline()).toBe('Already checked in at 18:05 (day pass)');
    expect(recentItems()[0]).toContain('(day pass)');
  });

  it('"Check in instead" checks in the member whose name was typed as a guest', async () => {
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Day pass')!.click();
    await settle();
    const guest = el.querySelector<HTMLInputElement>('#dp-guest')!;
    guest.value = 'Albana Jashari';
    guest.dispatchEvent(new Event('input'));
    const amount = el.querySelector<HTMLInputElement>('#dp-amount')!;
    amount.value = '250';
    amount.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('app-day-pass button[type="submit"]')!.click();
    await settle();
    const albana = { ...DAVID, id: 31, fullName: 'Albana Jashari' }; // ACTIVE
    backend.match((r) => r.url === SEARCH_URL).forEach((r) => r.flush({ content: [albana] }));
    await settle();

    [...el.querySelectorAll<HTMLButtonElement>('.name-warning button')]
      .find((b) => b.textContent?.trim() === 'Check in instead')!
      .click();
    await settle();
    expect(el.querySelector('app-day-pass')).toBeNull(); // the form closed, nothing sold
    backend
      .expectOne(`${environment.apiUrl}/api/members/31/checkins`)
      .flush({ ...WELCOME, memberId: 31, fullName: 'Albana Jashari', initials: 'AJ' });
    await settle();
    expect(headline()).toBe('Welcome, Albana Jashari');
  });
});
