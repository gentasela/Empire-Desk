import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { loginAs } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { LanguageService } from '../../shared/language.service';
import { MyCardPage } from './me';

const ME_URL = `${environment.apiUrl}/api/auth/me`;
const WAITING = 'Your account is waiting for approval.';
const QR_URL = `${environment.apiUrl}/api/me/qr`;
const LATEST_URL = `${environment.apiUrl}/api/me/checkins/latest`;
const VISITS_URL = `${environment.apiUrl}/api/me/visit-days`;
const NO_MEMBERSHIP_CODE = "You'll get your check-in code when you have a membership.";

// What /api/auth/me answers for a member (change only what a test needs)
function meAnswer(changes: object = {}) {
  return {
    email: 'laura.bennett@empire-desk.test',
    role: 'MEMBER',
    status: 'ACTIVE',
    fullName: 'Laura Bennett',
    currentMembershipStatus: 'ACTIVE',
    membershipStartDate: '2026-12-01',
    membershipEndDate: '2027-02-28',
    frozenUntil: null,
    ...changes,
  };
}

describe('MyCardPage', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [MyCardPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.match(QR_URL); // the QR card's own requests are tested in qr-card.spec.ts
    backend.match(LATEST_URL);
    backend.match(VISITS_URL); // the visits panel is tested in visits-panel.spec.ts
    backend.verify();
    localStorage.clear();
  });

  // Open the page; it asks /api/auth/me right away
  async function render() {
    const fixture = TestBed.createComponent(MyCardPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const me = backend.expectOne(ME_URL);
    // Answer and wait for the page to show it
    const answer = async (body: object) => {
      me.flush(body);
      await fixture.whenStable();
    };
    return { fixture, el, me, answer };
  }

  it('PENDING: shows only the "waiting for approval" message', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const { el, answer } = await render();

    // Shown immediately from the saved status, before the backend answers
    expect(el.textContent).toContain(WAITING);
    expect(el.textContent).toContain('Pay your membership at the front desk');

    await answer(
      meAnswer({ status: 'PENDING', currentMembershipStatus: 'NONE', membershipEndDate: null }),
    );
    expect(el.textContent).not.toContain('Your membership');
    expect(el.querySelector('app-qr-card')).toBeNull(); // no code while waiting
  });

  it('ACTIVE: shows "Loading…", then the badge and end date above the card message', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    expect(el.textContent).toContain('Loading your membership…');

    await answer(meAnswer());

    expect(el.querySelector('.current app-membership-badge')?.textContent).toContain('Active');
    expect(el.querySelector('.current')?.textContent).toContain('Ends 28 February 2027');
    // The live card asks for a code
    backend.expectOne(QR_URL);
    // Membership first, then the card
    const membership = el.querySelector('.my-membership')!;
    const card = el.querySelector('app-qr-card')!;
    expect(
      membership.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('ACTIVE without a membership: asks them to go to the desk', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(meAnswer({ currentMembershipStatus: 'NONE', membershipEndDate: null }));

    expect(el.textContent).toContain("You don't have a membership yet. Ask at the front desk");
    expect(el.querySelector('app-membership-badge')).toBeNull();
    expect(el.querySelector('app-qr-card')).toBeNull();
    expect(el.querySelector('.state-box')?.textContent).toContain(NO_MEMBERSHIP_CODE);
  });

  it('FROZEN: says the membership is paused until when', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(
      meAnswer({
        currentMembershipStatus: 'FROZEN',
        membershipEndDate: '2027-03-10',
        frozenUntil: '2026-12-10',
      }),
    );

    expect(el.querySelector('.current app-membership-badge')?.textContent).toContain('Frozen');
    expect(el.textContent).toContain('Your membership is paused until 10 December 2026.');
    expect(el.textContent).toContain('Ends 10 March 2027');
  });

  it('not frozen: no "paused" line', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(meAnswer({ frozenUntil: null }));
    expect(el.textContent).not.toContain('paused');
  });

  it('shows "Ended" for an expired membership', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(meAnswer({ currentMembershipStatus: 'EXPIRED', membershipEndDate: '2026-10-31' }));

    expect(el.querySelector('.current')?.textContent).toContain('Ended 31 October 2026');
  });

  it('switches the month name right away with the language', async () => {
    loginAs('MEMBER');
    const { fixture, el, answer } = await render();
    await answer(meAnswer());

    TestBed.inject(LanguageService).use('sq');
    await fixture.whenStable();
    expect(el.querySelector('.current')?.textContent).toContain('28 shkurt 2027');

    TestBed.inject(LanguageService).use('mk');
    await fixture.whenStable();
    expect(el.querySelector('.current')?.textContent).toContain('28 февруари 2027');
  });

  it('shows an error with "Try again" when /me fails (and no card without a status)', async () => {
    loginAs('MEMBER');
    const { fixture, el, me } = await render();
    me.error(new ProgressEvent('error')); // server unreachable
    await fixture.whenStable();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't load your membership.");
    expect(el.querySelector('app-qr-card')).toBeNull(); // we don't know the status yet

    (alert?.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    backend.expectOne(ME_URL).flush(meAnswer()); // asked again
    await fixture.whenStable();
    expect(el.querySelector('.current')?.textContent).toContain('Ends 28 February 2027');
  });

  it('switches from "waiting" to the membership when the owner approved meanwhile', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const { el, answer } = await render();
    expect(el.textContent).toContain(WAITING);

    await answer(
      meAnswer({ status: 'ACTIVE', currentMembershipStatus: 'NONE', membershipEndDate: null }),
    );

    expect(el.textContent).not.toContain(WAITING);
    expect(el.textContent).toContain('Ask at the front desk');
    expect(el.textContent).toContain(NO_MEMBERSHIP_CODE);
  });

  it('PENDING: keeps showing "waiting" when the check fails', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const { fixture, el, me } = await render();
    me.error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(el.textContent).toContain(WAITING); // no blank screen, no crash
  });

  // ---- The check-in card area ----

  it('FROZEN: no card, but when the code comes back', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(meAnswer({ currentMembershipStatus: 'FROZEN', frozenUntil: '2026-12-10' }));

    expect(el.querySelector('app-qr-card')).toBeNull();
    expect(el.querySelector('.state-box')?.textContent).toContain(
      'Your membership is paused until 10 December 2026, so there is no check-in code until then.',
    );
  });

  it('UPCOMING: says when the membership starts', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(
      meAnswer({ currentMembershipStatus: 'UPCOMING', membershipStartDate: '2026-12-15' }),
    );

    expect(el.querySelector('.state-box')?.textContent).toContain(
      'Your membership starts on 15 December 2026.',
    );
  });

  it('EXPIRED: asks them to renew at the desk', async () => {
    loginAs('MEMBER');
    const { el, answer } = await render();
    await answer(meAnswer({ currentMembershipStatus: 'EXPIRED', membershipEndDate: '2026-10-31' }));

    expect(el.querySelector('.state-box')?.textContent).toContain('Renew it at the front desk.');
  });

  it('shows the reason when the card is refused while the page is open', async () => {
    loginAs('MEMBER');
    const { fixture, el, answer } = await render();
    await answer(meAnswer()); // ACTIVE: the card asks for a code...

    // ...but meanwhile the owner froze the membership
    backend
      .expectOne(QR_URL)
      .flush({ status: 403, code: 'QR_FROZEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();

    // The card is gone at once, and /me is asked again to show the new status
    expect(el.querySelector('app-qr-card')).toBeNull();
    backend
      .expectOne(ME_URL)
      .flush(meAnswer({ currentMembershipStatus: 'FROZEN', frozenUntil: '2026-12-10' }));
    await fixture.whenStable();

    expect(el.querySelector('.current app-membership-badge')?.textContent).toContain('Frozen');
    expect(el.querySelector('.state-box')?.textContent).toContain(
      'Your membership is paused until 10 December 2026',
    );
  });
});
