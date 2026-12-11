import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { loginAs } from '../../../../testing/auth';
import { provideTestTranslations } from '../../../../testing/translations';
import { Membership, MembershipFreeze } from '../../../logic/membership';
import { LanguageService } from '../../../shared/language.service';
import { Member } from '../../../shared/members.service';
import { MembershipSection } from './membership-section';

const HISTORY_URL = `${environment.apiUrl}/api/members/5/memberships`;

// An active member whose membership ends on 28 Feb 2027
const ARTA: Member = {
  id: 5,
  fullName: 'Arta Berisha',
  email: 'arta.berisha@empire-desk.test',
  phoneNumber: null,
  photoUrl: null,
  createdAt: null,
  currentMembershipStatus: 'ACTIVE',
  membershipEndDate: '2027-02-28',
  frozenUntil: null,
  hasLogin: false,
};

// Her history, newest first (as the backend sends it)
const CURRENT: Membership = {
  id: 2,
  memberId: 5,
  plan: 'MONTHS_3',
  startDate: '2026-12-01',
  endDate: '2027-02-28',
  originalEndDate: '2027-02-28',
  amountPaid: 4500,
  createdAt: '2026-12-01T10:00:00Z',
  status: 'ACTIVE',
  daysLeft: 89,
  freezes: [],
};
const OLD: Membership = {
  ...CURRENT,
  id: 1,
  plan: 'MONTH_1',
  startDate: '2026-01-01',
  endDate: '2026-01-31',
  originalEndDate: '2026-01-31',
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

    expect(el.querySelector('.current app-membership-badge')).toBeNull(); // the badge is in the page header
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

  it('OWNER: shows a 6-month membership in the history', async () => {
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory([
      { ...CURRENT, plan: 'MONTHS_6', endDate: '2027-05-31', originalEndDate: '2027-05-31' },
    ]);
    expect(el.querySelector('.history-item')?.textContent).toContain('6 months');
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

    const alert = el.querySelector('.state-box[role="alert"]'); // the history's error box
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

  it('DESK: sees the end date, but no history (and it is not requested)', async () => {
    loginAs('DESK');
    await render(ARTA);

    expect(text()).toContain('Ends 28 February 2027');
    expect(text()).not.toContain('History');
    expect(el.querySelector('app-add-membership')).toBeNull(); // DESK can't add memberships
    // backend.verify() in afterEach: no request to the history address
  });

  // ---- Freezes ----

  // A 10-day freeze in December, as the backend sends it
  const FREEZE: MembershipFreeze = {
    id: 7,
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    days: 10,
    plannedDays: 10,
    endedEarly: false,
    status: 'RUNNING',
  };

  // Arta, frozen: end moved from 28 Feb to 10 Mar 2027
  const FROZEN_ARTA: Member = {
    ...ARTA,
    currentMembershipStatus: 'FROZEN',
    membershipEndDate: '2027-03-10',
    frozenUntil: '2026-12-10',
    hasLogin: false,
  };
  const FROZEN_ITEM: Membership = {
    ...CURRENT,
    status: 'FROZEN',
    endDate: '2027-03-10',
    originalEndDate: '2027-02-28',
    freezes: [FREEZE],
  };

  // Counts the (changed) events: the page reloads the member when it fires
  function countChanges(): () => number {
    let count = 0;
    fixture.componentInstance.changed.subscribe(() => count++);
    return () => count;
  }

  const button = (label: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(label)) as
      HTMLButtonElement | undefined;

  it('OWNER: shows the new end with the original one, "Frozen until" and the freeze', async () => {
    loginAs('OWNER');
    await render(FROZEN_ARTA);
    await answerHistory([FROZEN_ITEM]);

    const current = el.querySelector('.current')?.textContent ?? '';
    expect(current).toContain('Ends 10 March 2027');
    expect(current).toContain('(was 28 February)');
    expect(current).toContain('Frozen until 10 December 2026');
    // replace(/\s+/g, ' '): the template has line breaks; the browser shows single spaces
    expect(el.querySelector('.freezes')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Frozen 1 December 2026 – 10 December 2026 · 10 days',
    );
    expect(el.querySelector('#freeze-button')).toBeNull(); // already frozen: no "Freeze" button
  });

  it('puts a space before "·" after "(was …)"', async () => {
    loginAs('OWNER');
    // A freeze is over: active again, end moved from 28 Feb to 10 Mar
    await render({ ...ARTA, membershipEndDate: '2027-03-10' });
    await answerHistory([
      { ...CURRENT, endDate: '2027-03-10', originalEndDate: '2027-02-28', daysLeft: 99 },
    ]);

    const line = el.querySelector('.current p')?.textContent?.replace(/\s+/g, ' ');
    expect(line).toContain('(was 28 February) · 99 days left'); // not "…February)· 99"
  });

  it('OWNER: shows "ended early" and cancelled freezes', async () => {
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory([
      {
        ...CURRENT,
        freezes: [
          { ...FREEZE, endDate: '2026-12-03', days: 3, endedEarly: true, status: 'DONE' },
          {
            ...FREEZE,
            id: 8,
            startDate: '2026-12-20',
            endDate: null,
            days: 0,
            endedEarly: true,
            status: 'DONE',
          },
        ],
      },
    ]);

    const freezes = el.querySelectorAll('.freezes li');
    expect(freezes[0].textContent).toContain('3 days');
    expect(freezes[0].textContent).toContain('(ended early, 3 of 10 used)');
    expect(freezes[1].textContent).toContain('Freeze from 20 December 2026 cancelled');
    expect(el.querySelector('.freezes button')).toBeNull(); // both are over: no buttons
  });

  it('OWNER: "Freeze" opens the form; Cancel closes it and focus goes back', async () => {
    document.body.appendChild(el);
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory([CURRENT]);

    (el.querySelector('#freeze-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('app-freeze-form')).toBeTruthy();
    expect(document.activeElement?.id).toBe('freezeStart'); // focus in the form

    button('Cancel')!.click();
    await fixture.whenStable();
    expect(el.querySelector('app-freeze-form')).toBeNull();
    expect(document.activeElement?.id).toBe('freeze-button');
    el.remove();
  });

  it('OWNER: after freezing, says so and asks the page to reload', async () => {
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory([CURRENT]);
    const changes = countChanges();

    (el.querySelector('#freeze-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const days = el.querySelector('#freezeDays') as HTMLInputElement;
    days.value = '10';
    days.dispatchEvent(new Event('input'));
    (el.querySelector('app-freeze-form button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    backend.expectOne(`${environment.apiUrl}/api/memberships/2/freezes`).flush(FROZEN_ITEM);
    await fixture.whenStable();

    expect(el.querySelector('.done')?.textContent).toContain('Membership frozen.');
    expect(el.querySelector('app-freeze-form')).toBeNull();
    expect(changes()).toBe(1);
  });

  it('OWNER: "End freeze" asks first; "Keep it" sends nothing', async () => {
    document.body.appendChild(el);
    loginAs('OWNER');
    await render(FROZEN_ARTA);
    await answerHistory([FROZEN_ITEM]);

    button('End freeze')!.click();
    await fixture.whenStable();
    expect(text()).toContain('End this freeze today? The days not used are given back.');
    expect(document.activeElement?.id).toBe('freeze-confirm-7'); // focus on "Yes, end it"

    button('Keep it')!.click();
    await fixture.whenStable();
    expect(text()).not.toContain('End this freeze today?');
    expect(document.activeElement?.id).toBe('freeze-action-7'); // back on "End freeze"
    el.remove();
    // backend.verify(): no request was sent
  });

  it('OWNER: "End freeze" → "Yes, end it" ends a running freeze', async () => {
    loginAs('OWNER');
    await render(FROZEN_ARTA);
    await answerHistory([FROZEN_ITEM]);
    const changes = countChanges();

    button('End freeze')!.click();
    await fixture.whenStable();
    button('Yes, end it')!.click();
    await fixture.whenStable();
    const request = backend.expectOne(`${environment.apiUrl}/api/memberships/2/freezes/7/end`);
    expect(request.request.method).toBe('POST');
    expect(button('Ending…')?.disabled).toBe(true);

    request.flush(CURRENT);
    await fixture.whenStable();
    expect(el.querySelector('.done')?.textContent).toContain('Freeze ended.');
    expect(changes()).toBe(1);
  });

  it('OWNER: "Cancel freeze" for one that has not started, and a clear error when it fails', async () => {
    loginAs('OWNER');
    await render(ARTA);
    await answerHistory([{ ...CURRENT, freezes: [{ ...FREEZE, status: 'UPCOMING' }] }]);

    button('Cancel freeze')!.click();
    await fixture.whenStable();
    expect(text()).toContain('Cancel this freeze? No days will be frozen.');
    button('Yes, cancel it')!.click();
    await fixture.whenStable();
    backend
      .expectOne(`${environment.apiUrl}/api/memberships/2/freezes/7/end`)
      .flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't end the freeze. Try again.",
    );
    expect(button('Yes, cancel it')?.disabled).toBe(false); // can try again
  });

  it('DESK: sees "Frozen until", but cannot freeze or end freezes', async () => {
    loginAs('DESK');
    await render(FROZEN_ARTA);

    expect(text()).toContain('Frozen until 10 December 2026');
    expect(el.querySelector('#freeze-button')).toBeNull();
    expect(button('End freeze')).toBeUndefined();
    // backend.verify(): DESK loads no history
  });
});
