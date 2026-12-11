import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { loginAs } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { Member } from '../../shared/members.service';
import { MembersPage } from './members';

const LIST_URL = `${environment.apiUrl}/api/members`;
const SEARCH_URL = `${environment.apiUrl}/api/members/search`;

// Two fake members
const SARAH: Member = {
  id: 1,
  fullName: 'Sarah Mitchell',
  email: 'sarah.mitchell@empire-desk.test',
  phoneNumber: '+38970000011',
  photoUrl: null,
  createdAt: null,
  currentMembershipStatus: 'NONE',
  membershipEndDate: null,
  frozenUntil: null,
  hasLogin: false,
};
const DAVID: Member = {
  id: 2,
  fullName: 'David Turner',
  email: 'david.turner@empire-desk.test',
  phoneNumber: null,
  photoUrl: null,
  createdAt: null,
  currentMembershipStatus: 'NONE',
  membershipEndDate: null,
  frozenUntil: null,
  hasLogin: false,
};

// What Spring would answer for one page
function springPage(members: Member[], page = 0, totalPages = 1) {
  return { content: members, number: page, totalPages, totalElements: members.length };
}

describe('MembersPage', () => {
  let fixture: ComponentFixture<MembersPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear(); // logged out unless a test logs in
    TestBed.configureTestingModule({
      imports: [MembersPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MembersPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers(); // in case a test used fake timers
    backend.verify(); // no unexpected or unanswered requests
    localStorage.clear();
  });

  // The request the page sent for the full list (not a search)
  const listRequest = (): TestRequest => backend.expectOne((r) => r.url === LIST_URL);

  async function answer(request: TestRequest, body: object): Promise<void> {
    request.flush(body);
    await fixture.whenStable();
  }

  const text = () => el.textContent ?? '';

  it('shows skeleton rows while loading', () => {
    expect(el.querySelectorAll('.skeleton-row').length).toBe(5);
    expect(text()).toContain('Loading members…'); // for screen readers
    listRequest().flush(springPage([])); // finish the request
  });

  it('asks for the first page, sorted by name', () => {
    const request = listRequest();
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('size')).toBe('20');
    expect(request.request.params.get('sort')).toBe('fullName,asc');
    request.flush(springPage([]));
  });

  it('shows the members with links to their pages', async () => {
    await answer(listRequest(), springPage([SARAH, DAVID]));

    const rows = el.querySelectorAll('.members-table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Sarah Mitchell');
    expect(rows[0].textContent).toContain('sarah.mitchell@empire-desk.test');
    expect(rows[0].textContent).toContain('+38970000011');
    expect(rows[1].textContent).toContain('No phone'); // Besnik has none
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/members/1');
    expect(rows[0].querySelector('app-membership-badge')?.textContent).toContain('No membership');
    expect(el.querySelector('.skeleton')).toBeNull(); // loading is over
  });

  it("shows each member's membership status as a badge with text", async () => {
    const active = {
      ...SARAH,
      currentMembershipStatus: 'ACTIVE' as const,
      membershipEndDate: '2027-02-28',
    };
    const expired = {
      ...DAVID,
      currentMembershipStatus: 'EXPIRED' as const,
      membershipEndDate: '2026-01-31',
    };
    await answer(listRequest(), springPage([active, expired]));

    const badges = el.querySelectorAll('.members-table app-membership-badge span');
    expect(badges[0].textContent).toBe('Active');
    expect(badges[0].className).toContain('badge-success');
    expect(badges[1].textContent).toBe('Expired');
    expect(badges[1].className).toContain('badge-danger');
    // Phones: the cards show the same badges
    expect(el.querySelectorAll('.members-cards app-membership-badge').length).toBe(2);
  });

  it('shows a frozen member with the icy-blue "Frozen" badge', async () => {
    const frozen = {
      ...SARAH,
      currentMembershipStatus: 'FROZEN' as const,
      membershipEndDate: '2027-03-10',
      frozenUntil: '2026-12-10',
      hasLogin: false,
    };
    await answer(listRequest(), springPage([frozen]));

    const badge = el.querySelector('.members-table app-membership-badge span');
    expect(badge?.textContent).toBe('Frozen');
    expect(badge?.className).toContain('badge-frozen');
  });

  it('shows "No members yet" when the list is empty', async () => {
    await answer(listRequest(), springPage([]));
    expect(el.querySelector('.state-box')?.textContent).toContain('No members yet.');
  });

  it('shows an error with "Try again", which loads again', async () => {
    listRequest().flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't load the members.");

    (alert?.querySelector('button') as HTMLButtonElement).click(); // Try again
    await fixture.whenStable();
    await answer(listRequest(), springPage([SARAH])); // a new request was sent

    expect(text()).toContain('Sarah Mitchell');
  });

  it('waits 300 ms after typing before searching', async () => {
    await answer(listRequest(), springPage([SARAH, DAVID]));
    vi.useFakeTimers(); // we control the clock from here

    const input = el.querySelector('#member-search') as HTMLInputElement;
    for (const typed of ['A', 'Ar', 'Art']) {
      input.value = typed;
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(100); // typing fast: 100 ms between keys
    }
    expect(backend.match((r) => r.url === SEARCH_URL).length).toBe(0); // nothing yet

    vi.advanceTimersByTime(200); // 300 ms after the last key
    const search = backend.expectOne((r) => r.url === SEARCH_URL); // exactly ONE request
    expect(search.request.params.get('fullName')).toBe('Art');
    expect(search.request.params.get('page')).toBe('0');

    vi.useRealTimers();
    await answer(search, springPage([]));
    expect(el.querySelector('.state-box')?.textContent).toContain('No member matches “Art”.');
  });

  it('pages with previous / next and shows "Page x of y"', async () => {
    await answer(listRequest(), springPage([SARAH], 0, 3));

    const [previous, next] = Array.from(
      el.querySelectorAll('.pagination button'),
    ) as HTMLButtonElement[];
    expect(el.querySelector('.pagination')?.textContent).toContain('Page 1 of 3');
    expect(previous.disabled).toBe(true); // already on the first page

    next.click();
    await fixture.whenStable();
    const page2 = listRequest();
    expect(page2.request.params.get('page')).toBe('1'); // the backend counts from 0
    expect(next.disabled).toBe(true); // disabled while loading

    await answer(page2, springPage([DAVID], 1, 3));
    expect(el.querySelector('.pagination')?.textContent).toContain('Page 2 of 3');
    expect(previous.disabled).toBe(false);
  });

  it('hides the page buttons when there is only one page', async () => {
    await answer(listRequest(), springPage([SARAH], 0, 1));
    expect(el.querySelector('.pagination')).toBeNull();
  });

  // ---- Who sees "Waiting for approval" ----

  // Open the page again, after logging in as a role
  async function openAs(role: 'OWNER' | 'DESK'): Promise<void> {
    listRequest().flush(springPage([])); // the page opened in beforeEach (logged out)...
    fixture.destroy(); // ...is closed, so only the new page reacts to the login
    loginAs(role);
    fixture = TestBed.createComponent(MembersPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
    listRequest().flush(springPage([]));
  }

  it('shows "Waiting for approval" to the OWNER', async () => {
    await openAs('OWNER');
    expect(el.querySelector('app-pending-approvals')).toBeTruthy();
    backend.expectOne((r) => r.url === `${environment.apiUrl}/api/users`).flush([]);
  });

  it("hides it from DESK, and doesn't even ask the backend", async () => {
    await openAs('DESK');
    expect(el.querySelector('app-pending-approvals')).toBeNull();
    expect(el.textContent).not.toContain('Waiting for approval');
    // backend.verify(): no request to /api/users
  });

  // ---- New member ----

  it('opens "New member" and goes to the new member\'s page after saving', async () => {
    listRequest().flush(springPage([])); // the list of the page
    await fixture.whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const newButton = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'New member',
    )!;
    newButton.click();
    await fixture.whenStable();
    const name = el.querySelector<HTMLInputElement>('#nm-name')!;
    name.value = 'Sarah Mitchell';
    name.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('app-new-member button[type="submit"]')!.click();
    await fixture.whenStable();

    backend
      .expectOne((r) => r.method === 'POST' && r.url === LIST_URL)
      .flush(SARAH, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/members', 1]);
  });

  it('closes the form with Cancel and gives the focus back to the button', async () => {
    listRequest().flush(springPage([]));
    await fixture.whenStable();
    const newButton = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'New member',
    )!;
    newButton.click();
    await fixture.whenStable();
    [...el.querySelectorAll('app-new-member button')]
      .find((b) => b.textContent?.trim() === 'Cancel')!
      .dispatchEvent(new MouseEvent('click'));
    await fixture.whenStable();
    expect(el.querySelector('app-new-member')).toBeNull();
    expect(document.activeElement).toBe(newButton);
  });

  it('shows "No email" for a walk-in without one', async () => {
    listRequest().flush(springPage([{ ...DAVID, email: null }]));
    await fixture.whenStable();
    expect(el.querySelector('tbody')?.textContent).toContain('No email');
  });
});
