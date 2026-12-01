import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { loginAs } from '../../../../testing/auth';
import { provideTestTranslations } from '../../../../testing/translations';
import { Membership } from '../../../logic/membership';
import { LanguageService } from '../../../shared/language.service';
import { Member } from '../../../shared/members.service';
import { MembershipSection } from './membership-section';

const HISTORY_URL = `${environment.apiUrl}/api/members/5/memberships`;

// An active member whose membership ends on 28 Feb 2027
const ARTA: Member = {
  id: 5,
  fullName: 'Arta Krasniqi',
  email: 'arta@example.com',
  phoneNumber: null,
  photoUrl: null,
  currentMembershipStatus: 'ACTIVE',
  membershipEndDate: '2027-02-28',
};

// Her history, newest first (as the backend sends it)
const CURRENT: Membership = {
  id: 2,
  memberId: 5,
  plan: 'MONTHS_3',
  startDate: '2026-12-01',
  endDate: '2027-02-28',
  amountPaid: 4500,
  createdAt: '2026-12-01T10:00:00Z',
  status: 'ACTIVE',
  daysLeft: 89,
};
const OLD: Membership = {
  ...CURRENT,
  id: 1,
  plan: 'MONTH_1',
  startDate: '2026-01-01',
  endDate: '2026-01-31',
  amountPaid: 1500,
  status: 'EXPIRED',
  daysLeft: 0,
};

describe('MembershipSection', () => {
  let fixture: ComponentFixture<MembershipSection>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [MembershipSection],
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
    backend.verify(); // no unexpected requests (e.g. DESK must not load the history)
    localStorage.clear();
  });

  async function render(member: Member): Promise<void> {
    fixture = TestBed.createComponent(MembershipSection);
    fixture.componentRef.setInput('member', member);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  async function answerHistory(body: Membership[] | null, status = 200): Promise<void> {
    const request = backend.expectOne(HISTORY_URL);
    if (status === 200) request.flush(body);
    else request.flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();
  }

  const text = () => el.textContent ?? '';

  it('OWNER: shows the status, end date, days left and the history', async () => {
    loginAs('OWNER');
    await render(ARTA);
    expect(text()).toContain('Loading memberships…');

    await answerHistory([CURRENT, OLD]);

    expect(el.querySelector('.current app-membership-badge')?.textContent).toContain('Active');
    expect(text()).toContain('Ends 28 February 2027');
    expect(text()).toContain('89 days left'); // counted by the backend

    const items = el.querySelectorAll('.history-item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('3 months');
    expect(items[0].textContent).toContain('1 December 2026 – 28 February 2027');
    expect(items[0].textContent).toContain('4,500 MKD');
    expect(items[1].textContent).toContain('Expired');
    expect(el.querySelector('app-add-membership')).toBeTruthy(); // OWNER can add one
  });

  it('OWNER: says so when there are no memberships yet', async () => {
    loginAs('OWNER');
    await render({ ...ARTA, currentMembershipStatus: 'NONE', membershipEndDate: null });
    await answerHistory([]);

    expect(el.querySelector('.current')?.textContent).toContain('No membership yet.');
    expect(text()).toContain('No memberships yet.');
  });

  it('OWNER: shows an error with "Try again" when the history fails', async () => {
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory(null, 500);

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't load the memberships.");
    (alert?.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    await answerHistory([CURRENT]); // loaded again

    expect(el.querySelectorAll('.history-item').length).toBe(1);
  });

  it('shows "Ended" (and no days left) for an expired member', async () => {
    loginAs('OWNER');
    await render({ ...ARTA, currentMembershipStatus: 'EXPIRED', membershipEndDate: '2026-01-31' });
    await answerHistory([OLD]);

    expect(text()).toContain('Ended 31 January 2026');
    expect(text()).not.toContain('days left');
  });

  it('changes the month names right away when the language is switched', async () => {
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory([CURRENT]);
    const language = TestBed.inject(LanguageService);
    const endDate = () => el.querySelector('.current p')?.textContent ?? '';
    const period = () => el.querySelector('.history-item')?.textContent ?? '';

    language.use('sq'); // like clicking "AL" in the header
    await fixture.whenStable();
    expect(endDate()).toContain('28 shkurt 2027');
    expect(period()).toContain('1 dhjetor 2026 – 28 shkurt 2027');

    language.use('mk');
    await fixture.whenStable();
    expect(endDate()).toContain('28 февруари 2027');
    expect(endDate()).not.toContain('г.'); // no "year" abbreviation
    expect(period()).toContain('4.500 MKD');

    language.use('en');
    await fixture.whenStable();
    expect(endDate()).toContain('28 February 2027');
  });

  it('DESK: sees the status and end date, but no history (and it is not requested)', async () => {
    loginAs('DESK');
    await render(ARTA);

    expect(el.querySelector('.current app-membership-badge')?.textContent).toContain('Active');
    expect(text()).toContain('Ends 28 February 2027');
    expect(text()).not.toContain('History');
    expect(el.querySelector('app-add-membership')).toBeNull(); // DESK can't add memberships
    // backend.verify() in afterEach: no request to the history address
  });
});
