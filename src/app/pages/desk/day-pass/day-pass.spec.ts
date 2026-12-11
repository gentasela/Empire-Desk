import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../../../environments/environment';
import { provideTestTranslations } from '../../../../testing/translations';
import { DayPassAnswer } from '../../../logic/day-pass';
import { InfoService } from '../../../shared/info.service';
import { Member } from '../../../shared/members.service';
import { DayPass } from './day-pass';

const DAY_PASS_URL = `${environment.apiUrl}/api/day-passes`;
const SEARCH_URL = `${environment.apiUrl}/api/members/search`;
const INFO_URL = `${environment.apiUrl}/api/info`;

// Two members found by the search: one may buy a day pass (expired), one can just check in
const BESNIK: Member = {
  id: 21,
  fullName: 'Besnik Krasniqi',
  email: null,
  phoneNumber: null,
  photoUrl: null,
  createdAt: null,
  currentMembershipStatus: 'EXPIRED',
  membershipEndDate: '2026-11-30',
  frozenUntil: null,
  hasLogin: false,
};
const BEKIM: Member = {
  ...BESNIK,
  id: 22,
  fullName: 'Bekim Shala',
  currentMembershipStatus: 'ACTIVE',
  membershipEndDate: '2027-01-31',
};

// What the backend answers after selling
const SOLD: DayPassAnswer = {
  checkInId: 5,
  memberId: null,
  fullName: 'Mia Clark',
  amountPaid: 250,
  checkedInAt: '2026-12-11T17:05:00Z',
};

describe('DayPass', () => {
  let fixture: ComponentFixture<DayPass>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  let sold: DayPassAnswer[];
  let cancelled: number;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // the search waits 300 ms
    TestBed.configureTestingModule({
      imports: [DayPass],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    // The price list arrives (the app asks for it when it starts)
    TestBed.inject(InfoService).load();
    backend
      .expectOne(INFO_URL)
      .flush({ demoMode: false, prices: { MONTH_1: 1500, DAY_PASS: 250 } });

    fixture = TestBed.createComponent(DayPass);
    el = fixture.nativeElement;
    sold = [];
    cancelled = 0;
    fixture.componentInstance.sold.subscribe((answer) => sold.push(answer));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await settle();
  });

  afterEach(() => {
    vi.useRealTimers();
    backend.verify(); // no request left unanswered or unexpected
  });

  async function settle(ms = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    await fixture.whenStable();
  }

  const field = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const radio = (value: string) =>
    el.querySelector<HTMLInputElement>(`input[name="who"][value="${value}"]`)!;
  const alertText = () => el.querySelector('[role="alert"]')?.textContent?.trim();

  // Type into a field like a person (the form hears the "input" event)
  async function type(id: string, value: string): Promise<void> {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
    await settle();
  }

  async function submit(): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();
  }

  // The "is this guest a member?" searches: answer each with these members (by default nobody).
  // Returns the texts that were searched for.
  async function answerNameCheck(found: (text: string) => Member[] = () => []): Promise<string[]> {
    const requests = backend.match((request) => request.url === SEARCH_URL);
    const texts = requests.map((request) => request.request.params.get('fullName')!);
    requests.forEach((request, i) => request.flush({ content: found(texts[i]) }));
    await settle();
    return texts;
  }

  // "Member", then search for a name (after the 300 ms wait) and get these members back
  async function searchMember(found: Member[]): Promise<void> {
    radio('member').click();
    await settle();
    await type('dp-search', 'Be');
    await settle(300);
    backend.expectOne((request) => request.url === SEARCH_URL).flush({ content: found });
    await settle();
  }

  it('starts with "Guest", the price from the price list, and the focus on the choice', () => {
    expect(radio('guest').checked).toBe(true);
    expect(document.activeElement).toBe(radio('guest'));
    expect(el.querySelector('legend')?.textContent).toContain('Who is it for?');
    expect(el.querySelector('label[for="dp-guest"]')?.textContent).toContain("Guest's name");
    expect(field('dp-amount').value).toBe('250');
    expect(field('dp-amount').type).toBe('text'); // no arrows
    expect(field('dp-amount').getAttribute('inputmode')).toBe('numeric');
    // The same hint as the other amount fields when the price comes from the price list
    expect(el.querySelector('#dp-amount-hint')?.textContent).toContain(
      'From the price list – change it for a discount.',
    );
  });

  // The bug from testing: a guest named "test111" for 250 showed a "member" message
  it('sends a guest with a name exactly like this, and never shows a "member" error', async () => {
    await type('dp-guest', 'test111');
    await submit();
    await answerNameCheck(); // no member with this name
    const request = backend.expectOne(DAY_PASS_URL);
    expect(request.request.body).toEqual({ memberId: null, guestName: 'test111', amountPaid: 250 });
    // An older backend without /api/day-passes answers 404
    request.flush(null, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(alertText()).toBe("Couldn't sell the day pass. Try again.");
    expect(alertText()).not.toContain('member');
    expect(sold).toEqual([]);
  });

  it('sends a guest without a name with guestName null, and never shows a "member" error', async () => {
    await submit();
    const request = backend.expectOne(DAY_PASS_URL);
    expect(request.request.body).toEqual({ memberId: null, guestName: null, amountPaid: 250 });
    request.flush({ code: 'ALREADY_CHECKED_IN' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(alertText()).toBe("Couldn't sell the day pass. Try again.");
  });

  it('says when this login may not sell', async () => {
    await submit();
    backend.expectOne(DAY_PASS_URL).flush(null, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(alertText()).toBe("Your account can't sell day passes.");
  });

  it('sells to a guest with a trimmed name and tells the page', async () => {
    await type('dp-guest', '  Mia Clark ');
    await submit();
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Checking the name…');
    expect(await answerNameCheck()).toEqual(['mia', 'cla']); // the start of each word
    const request = backend.expectOne(DAY_PASS_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      memberId: null,
      guestName: 'Mia Clark',
      amountPaid: 250,
    });
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Selling…');
    request.flush(SOLD);
    await settle();
    expect(sold).toEqual([SOLD]);
  });

  it('sells to a guest without a name, at a changed price', async () => {
    await type('dp-amount', '200');
    await submit();
    expect(backend.expectOne(DAY_PASS_URL).request.body).toEqual({
      memberId: null,
      guestName: null,
      amountPaid: 200,
    });
  });

  it('finds a member, lets the desk choose only one without a running membership, and sells', async () => {
    await searchMember([BESNIK, BEKIM]);
    const rows = [...el.querySelectorAll('.results li')];
    expect(rows[0].textContent).toContain('Expired');
    expect(rows[1].textContent).toContain('Has a membership – check in instead');
    expect(rows[1].querySelector('button')).toBeNull(); // no "Choose" for Bekim

    const choose = rows[0].querySelector('button')!;
    expect(choose.getAttribute('aria-label')).toBe('Choose Besnik Krasniqi');
    choose.click();
    await settle();
    expect(el.querySelector('.chosen')?.textContent).toContain('Besnik Krasniqi');
    expect(document.activeElement).toBe(field('dp-change')); // the list is gone: focus nearby

    await submit();
    expect(backend.expectOne(DAY_PASS_URL).request.body).toEqual({
      memberId: 21,
      guestName: null,
      amountPaid: 250,
    });
  });

  it('"Change" goes back to the search', async () => {
    await searchMember([BESNIK]);
    el.querySelector<HTMLButtonElement>('.results button')!.click();
    await settle();
    field('dp-change').click();
    await settle();
    expect(el.querySelector('.chosen')).toBeNull();
    expect(document.activeElement).toBe(field('dp-search'));
  });

  it('asks for a member before selling and focuses the search', async () => {
    radio('member').click();
    await settle();
    await submit();
    expect(el.textContent).toContain('Search for the member and choose them.');
    expect(document.activeElement).toBe(field('dp-search'));
    // backend.verify(): nothing was sent
  });

  it('checks the amount like the other forms', async () => {
    await type('dp-amount', '2.5');
    await submit();
    expect(field('dp-amount').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field('dp-amount'));
  });

  it('explains a refusal and lets the desk try again', async () => {
    vi.setSystemTime(Date.parse('2026-12-11T17:30:00Z'));
    await searchMember([BESNIK]);
    el.querySelector<HTMLButtonElement>('.results button')!.click();
    await settle();
    await submit();
    backend.expectOne(DAY_PASS_URL).flush(
      {
        code: 'ALREADY_CHECKED_IN',
        details: { fullName: 'Besnik Krasniqi', checkedInAt: '2026-12-11T17:05:00Z' },
      },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(alertText()).toBe('Already checked in at 18:05'); // same text as a scan
    expect(sold).toEqual([]);
    expect(el.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(false);
  });

  it('closes with Cancel and with Escape', async () => {
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.trim() === 'Cancel')!
      .click();
    field('dp-guest').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cancelled).toBe(2);
  });

  it('works in Albanian and Macedonian', async () => {
    TestBed.inject(TranslateService).use('sq');
    await settle();
    expect(el.querySelector('h2')?.textContent).toContain('Hyrje ditore');
    TestBed.inject(TranslateService).use('mk');
    await settle();
    expect(el.querySelector('h2')?.textContent).toContain('Дневен влез');
  });

  // ---- A guest's name that belongs to a member ----

  // Albana Jashari has a running membership; Albana Krasniqi's has expired
  const ALBANA: Member = {
    ...BESNIK,
    id: 31,
    fullName: 'Albana Jashari',
    currentMembershipStatus: 'ACTIVE',
  };
  const ALBANA_K: Member = { ...BESNIK, id: 32, fullName: 'Albana Krasniqi' };

  it('warns that a guest name is an active member and can check them in instead', async () => {
    const checkIns: Member[] = [];
    fixture.componentInstance.checkInInstead.subscribe((member) => checkIns.push(member));
    await type('dp-guest', 'albana jashari'); // other case
    await submit();
    await answerNameCheck((text) => (text === 'alb' ? [ALBANA, ALBANA_K] : [ALBANA]));

    const warning = el.querySelector('[role="alert"] .name-warning')!;
    expect(warning.textContent).toContain(
      'Albana Jashari is a member (Active) – check in instead?',
    );
    expect(warning.textContent).not.toContain('Albana Krasniqi'); // "jashari" doesn't fit her
    expect(document.activeElement?.textContent?.trim()).toBe('Check in instead');
    // backend.verify(): nothing was sold yet

    (document.activeElement as HTMLButtonElement).click();
    expect(checkIns).toEqual([ALBANA]);
  });

  it('matches without accents and partly', async () => {
    await type('dp-guest', 'Albána');
    await submit();
    await answerNameCheck(() => [ALBANA, ALBANA_K]);
    const text = el.querySelector('.name-warning')?.textContent;
    expect(text).toContain('Albana Jashari is a member (Active)');
    // Expired: the day pass can go to the member (it counts as her visit)
    expect(text).toContain(
      'Albana Krasniqi is a member (Expired) – sell the day pass to the member?',
    );
  });

  it('"Sell to a guest anyway" sells to the guest (two people can have the same name)', async () => {
    await type('dp-guest', 'Albana Jashari');
    await submit();
    await answerNameCheck(() => [ALBANA]);
    [...el.querySelectorAll<HTMLButtonElement>('.name-warning button')]
      .find((b) => b.textContent?.trim() === 'Sell to a guest anyway')!
      .click();
    await settle();
    expect(backend.expectOne(DAY_PASS_URL).request.body).toEqual({
      memberId: null,
      guestName: 'Albana Jashari',
      amountPaid: 250,
    });
  });

  it('"Sell to the member" sells the day pass to the member with an expired membership', async () => {
    await type('dp-guest', 'Albana Krasniqi');
    await submit();
    await answerNameCheck(() => [ALBANA_K]);
    el.querySelector<HTMLButtonElement>('.name-warning li button')!.click();
    await settle();
    expect(backend.expectOne(DAY_PASS_URL).request.body).toEqual({
      memberId: 32,
      guestName: null,
      amountPaid: 250,
    });
  });

  it('forgets the warning when the name changes', async () => {
    await type('dp-guest', 'Albana Jashari');
    await submit();
    await answerNameCheck(() => [ALBANA]);
    await type('dp-guest', 'Mia Clark');
    expect(el.querySelector('.name-warning')).toBeNull();
  });

  it("doesn't block the sale when the members can't be searched", async () => {
    await type('dp-guest', 'Mia Clark');
    await submit();
    // The first search fails (the others are then cancelled: forkJoin stops at the first error)
    backend
      .match((request) => request.url === SEARCH_URL)[0]
      .flush(null, { status: 500, statusText: 'Error' });
    await settle();
    backend.expectOne(DAY_PASS_URL).flush(SOLD); // sold anyway
  });

  it('refuses a chosen member with a running membership even if the list was old', async () => {
    await searchMember([BESNIK]);
    el.querySelector<HTMLButtonElement>('.results button')!.click();
    await settle();
    await submit();
    // Besnik renewed in the meantime: the backend refuses
    backend
      .expectOne(DAY_PASS_URL)
      .flush({ code: 'MEMBERSHIP_RUNNING' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(alertText()).toBe('Has a running membership – check them in instead');
    expect(sold).toEqual([]);
  });
});
