import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../../environments/environment';
import { provideTestTranslations } from '../../../testing/translations';
import { todayInGym } from '../../logic/membership';
import { InfoService } from '../info.service';
import { Member } from '../members.service';
import { NewMember } from './new-member';

const MEMBERS_URL = `${environment.apiUrl}/api/members`;
const INFO_URL = `${environment.apiUrl}/api/info`;

// What the backend answers after saving
const ARTA: Member = {
  id: 31,
  fullName: 'Arta Berisha',
  email: null,
  phoneNumber: '+38970000051',
  photoUrl: null,
  createdAt: '2026-12-11T10:00:00Z',
  currentMembershipStatus: 'NONE',
  membershipEndDate: null,
  frozenUntil: null,
  hasLogin: false,
};

describe('NewMember', () => {
  let fixture: ComponentFixture<NewMember>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  let created: Member[];
  let cancelled: number;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NewMember],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NewMember);
    el = fixture.nativeElement;
    created = [];
    cancelled = 0;
    fixture.componentInstance.created.subscribe((member) => created.push(member));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await fixture.whenStable();
  });

  afterEach(() => backend.verify()); // no request left unanswered or unexpected

  const field = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const text = () => el.textContent ?? '';

  // Type into a field like a person (the form hears the "input" event)
  async function type(id: string, value: string): Promise<void> {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function tick(id: string): Promise<void> {
    field(id).click(); // a checkbox
    await fixture.whenStable();
  }

  // The price list arrives from GET /api/info (the app asks for it when it starts)
  async function pricesArrive(): Promise<void> {
    TestBed.inject(InfoService).load();
    backend.expectOne(INFO_URL).flush({
      demoMode: false,
      prices: { MONTH_1: 1500, MONTHS_3: 4000, MONTHS_6: 7500, MONTHS_12: 14000 },
    });
    await fixture.whenStable();
  }

  async function submit(): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
  }

  it('has labelled fields and starts in the name field', () => {
    for (const id of ['nm-name', 'nm-phone', 'nm-email']) {
      expect(el.querySelector(`label[for="${id}"]`), id).toBeTruthy();
    }
    expect(document.activeElement).toBe(field('nm-name'));
    expect(el.querySelector('#nm-plan')).toBeNull(); // the membership fields come with the checkbox
  });

  it('shows the plans (with 6 months) and today as the start when a membership is added', async () => {
    await tick('nm-with');
    const options = Array.from(field('nm-plan').querySelectorAll('option')).map(
      (o) => o.textContent,
    );
    expect(options).toEqual(['1 month', '3 months', '6 months', '12 months']);
    expect(field('nm-start').value).toBe(todayInGym(new Date()));
  });

  it('shows the errors after the first try and focuses the first wrong field', async () => {
    await type('nm-phone', '070 123');
    await submit();
    expect(text()).toContain('Enter the full name.');
    expect(text()).toContain('Enter a Macedonian number, e.g. 070 123 456.');
    expect(field('nm-name').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field('nm-name'));
    backend.expectNone(MEMBERS_URL); // nothing sent
  });

  it('sends the phone as +389…, an empty email as null, and tells the page', async () => {
    await type('nm-name', '  Arta Berisha ');
    await type('nm-phone', '070 000 051');
    await submit();
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Saving…');

    const request = backend.expectOne(MEMBERS_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      fullName: 'Arta Berisha',
      phoneNumber: '+38970000051',
      email: null,
      firstMembership: null,
      allowSharedPhone: false,
    });
    request.flush(ARTA, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(created).toEqual([ARTA]);
  });

  it('sends the first membership when it is ticked', async () => {
    await type('nm-name', 'Arta Berisha');
    await tick('nm-with');
    field('nm-plan').value = 'MONTHS_6';
    field('nm-plan').dispatchEvent(new Event('change'));
    await type('nm-amount', '7500');
    await submit();
    expect(backend.expectOne(MEMBERS_URL).request.body.firstMembership).toEqual({
      plan: 'MONTHS_6',
      startDate: todayInGym(new Date()),
      amountPaid: 7500,
    });
  });

  it('has a text amount field (no arrows) with the number keys on phones, and reads "7 500"', async () => {
    await type('nm-name', 'Arta Berisha');
    await tick('nm-with');
    expect(field('nm-amount').getAttribute('type')).toBe('text');
    expect(field('nm-amount').getAttribute('inputmode')).toBe('numeric');
    await type('nm-amount', '7 500');
    await submit();
    expect(backend.expectOne(MEMBERS_URL).request.body.firstMembership.amountPaid).toBe(7500);
  });

  it('refuses an amount that is not a whole number', async () => {
    await type('nm-name', 'Arta Berisha');
    await tick('nm-with');
    await type('nm-amount', '1.500');
    await submit();
    expect(text()).toContain('Enter whole denars with digits only, e.g. 1500.');
    backend.expectNone(MEMBERS_URL);
  });

  it('needs the amount only when a membership is added', async () => {
    await type('nm-name', 'Arta Berisha');
    await tick('nm-with');
    await submit();
    expect(text()).toContain('Enter the amount paid.');
    backend.expectNone(MEMBERS_URL);
  });

  it('warns about a likely duplicate and links to the existing member', async () => {
    await type('nm-name', 'Arta Berisha');
    await type('nm-phone', '+389 70 000 051');
    await submit();
    backend
      .expectOne(MEMBERS_URL)
      .flush(
        { code: 'MEMBER_PHONE_EXISTS', details: { memberId: 7 } },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();

    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('This person may already be a member.');
    expect(alert.textContent).toContain('A member with this phone number is already saved.');
    expect(alert.querySelector('a')?.getAttribute('href')).toBe('/members/7');
    expect(created).toEqual([]); // not saved
    expect(el.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(false); // can try again
  });

  it('lets the desk add someone anyway when only the phone is shared (a family)', async () => {
    await type('nm-name', 'Olivia Wilson');
    await type('nm-phone', '070 000 051');
    await submit();
    backend
      .expectOne(MEMBERS_URL)
      .flush(
        { code: 'MEMBER_PHONE_EXISTS', details: { memberId: 7 } },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();

    const addAnyway = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Add anyway',
    )!;
    addAnyway.click();
    await fixture.whenStable();
    const request = backend.expectOne(MEMBERS_URL);
    expect(request.request.body.allowSharedPhone).toBe(true);
    request.flush(ARTA, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(created).toEqual([ARTA]);
  });

  it('never offers "Add anyway" for a shared email', async () => {
    await type('nm-name', 'Arta Berisha');
    await type('nm-email', 'arta.berisha@empire-desk.test');
    await submit();
    backend
      .expectOne(MEMBERS_URL)
      .flush(
        { code: 'MEMBER_EMAIL_EXISTS', details: { memberId: 7 } },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(el.textContent).toContain('A member with this email is already saved.');
    expect(el.textContent).not.toContain('Add anyway');
  });

  it('fills in the price of the chosen plan, which the desk can still change', async () => {
    await pricesArrive();
    await tick('nm-with');
    expect(field('nm-amount').value).toBe('1500');
    expect(el.textContent).toContain('From the price list – change it for a discount.');
    field('nm-plan').value = 'MONTHS_3';
    field('nm-plan').dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(field('nm-amount').value).toBe('4000');

    await type('nm-name', 'Arta Berisha');
    await type('nm-amount', '3500'); // a discount
    await submit();
    expect(backend.expectOne(MEMBERS_URL).request.body.firstMembership.amountPaid).toBe(3500);
  });

  it('shows a general error when the server is unreachable', async () => {
    await type('nm-name', 'Arta Berisha');
    await submit();
    backend.expectOne(MEMBERS_URL).error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      TestBed.inject(TranslateService).instant('login.errors.unreachable'),
    );
  });

  it('closes with Cancel and with Escape', async () => {
    el.querySelector<HTMLButtonElement>('button.button-outline')!.click();
    field('nm-name').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cancelled).toBe(2);
  });

  it('works in Albanian and Macedonian', async () => {
    TestBed.inject(TranslateService).use('sq');
    await fixture.whenStable();
    expect(text()).toContain('Anëtar i ri');
    TestBed.inject(TranslateService).use('mk');
    await fixture.whenStable();
    expect(text()).toContain('Нов член');
  });
});

// The same form with [member]: "Edit details" on the member's page
describe('NewMember in edit mode', () => {
  let fixture: ComponentFixture<NewMember>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  let updated: Member[];

  // Elena: a member with a login (she logs in with her email)
  const ELENA: Member = {
    id: 12,
    fullName: 'Elena Ristova',
    email: 'elena.ristova@empire-desk.test',
    phoneNumber: '+38970000052',
    photoUrl: null,
    createdAt: '2026-11-02T10:00:00Z',
    currentMembershipStatus: 'ACTIVE',
    membershipEndDate: '2027-01-31',
    frozenUntil: null,
    hasLogin: true,
  };
  const WALK_IN: Member = { ...ELENA, email: null, hasLogin: false };
  const MEMBER_URL = `${MEMBERS_URL}/12`;

  // Open the form for a member, like the member's page does
  async function open(member: Member): Promise<void> {
    TestBed.configureTestingModule({
      imports: [NewMember],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NewMember);
    fixture.componentRef.setInput('member', member);
    el = fixture.nativeElement;
    updated = [];
    fixture.componentInstance.updated.subscribe((saved) => updated.push(saved));
    await fixture.whenStable();
  }

  afterEach(() => backend.verify());

  const field = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;

  async function type(id: string, value: string): Promise<void> {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function submit(): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
  }

  it('is filled in with the current details, without the membership part', async () => {
    await open(WALK_IN);
    expect(el.querySelector('h2')?.textContent).toContain('Edit details');
    expect(field('nm-name').value).toBe('Elena Ristova');
    expect(field('nm-phone').value).toBe('+389 70 000 052');
    expect(field('nm-email').value).toBe('');
    expect(el.querySelector('#nm-with')).toBeNull(); // no "Add the first membership"
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Save changes');
    expect(document.activeElement).toBe(field('nm-name')); // cursor in the name
  });

  it('sends the cleaned details with PUT and tells the page', async () => {
    await open(WALK_IN);
    await type('nm-name', ' Elena Ristova-Petrova ');
    await type('nm-phone', '');
    await type('nm-email', 'Elena.R@Empire-Desk.test');
    await submit();

    const request = backend.expectOne(MEMBER_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      fullName: 'Elena Ristova-Petrova',
      phoneNumber: null, // the phone was removed
      email: 'elena.r@empire-desk.test',
      allowSharedPhone: false,
    });
    const saved = { ...WALK_IN, fullName: 'Elena Ristova-Petrova', phoneNumber: null };
    request.flush(saved);
    await fixture.whenStable();
    expect(updated).toEqual([saved]);
  });

  it('checks the fields like "New member"', async () => {
    await open(WALK_IN);
    await type('nm-name', '  ');
    await submit();
    expect(el.textContent).toContain('Enter the full name.');
    expect(document.activeElement).toBe(field('nm-name')); // the first wrong field
    // backend.verify(): nothing was sent
  });

  it('locks the email of a member with a login and says why', async () => {
    await open(ELENA);
    const email = field('nm-email');
    expect(email.readOnly).toBe(true); // still focusable and read out, unlike disabled
    expect(email.value).toBe('elena.ristova@empire-desk.test');
    const hint = el.querySelector(`#${email.getAttribute('aria-describedby')}`);
    expect(hint?.textContent).toContain("logs in with this email, so it can't be changed");

    await submit();
    // The same email is sent back, so the backend keeps it
    const request = backend.expectOne(MEMBER_URL);
    expect(request.request.body.email).toBe('elena.ristova@empire-desk.test');
    request.flush(ELENA);
  });

  it('explains a locked email when the backend refuses it', async () => {
    await open(WALK_IN); // the page didn't know about the login yet
    await type('nm-email', 'elena.new@empire-desk.test');
    await submit();
    backend
      .expectOne(MEMBER_URL)
      .flush(
        { code: 'MEMBER_EMAIL_LOCKED', details: { memberId: 12 } },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "This member logs in with this email, so it can't be changed here.",
    );
    expect(updated).toEqual([]);
  });

  it('warns about another member\'s phone and can "Save anyway"', async () => {
    await open(WALK_IN);
    await type('nm-phone', '070 000 053');
    await submit();
    backend
      .expectOne(MEMBER_URL)
      .flush(
        { code: 'MEMBER_PHONE_EXISTS', details: { memberId: 7 } },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();

    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('Another member has this phone number.');
    expect(alert.querySelector('a')?.getAttribute('href')).toBe('/members/7');
    const saveAnyway = [...alert.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Save anyway',
    )!;
    saveAnyway.click();
    await fixture.whenStable();
    const request = backend.expectOne(MEMBER_URL);
    expect(request.request.body.allowSharedPhone).toBe(true);
    request.flush(WALK_IN);
  });

  it('refuses another member\'s email without "Save anyway"', async () => {
    await open(WALK_IN);
    await type('nm-email', 'arta.berisha@empire-desk.test');
    await submit();
    backend
      .expectOne(MEMBER_URL)
      .flush(
        { code: 'MEMBER_EMAIL_EXISTS', details: { memberId: 5 } },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();

    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('Another member has this email.');
    expect(alert.querySelector('button')).toBeNull();
  });

  it('works in Albanian and Macedonian', async () => {
    await open(ELENA);
    TestBed.inject(TranslateService).use('sq');
    await fixture.whenStable();
    expect(el.textContent).toContain('Ndrysho të dhënat');
    TestBed.inject(TranslateService).use('mk');
    await fixture.whenStable();
    expect(el.textContent).toContain('Измени податоци');
  });
});
