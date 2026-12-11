import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { loginAs } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { LanguageService } from '../../shared/language.service';
import { Member } from '../../shared/members.service';
import { MemberDetailPage } from './member-detail';

const MEMBER_URL = `${environment.apiUrl}/api/members/5`;

const ARTA: Member = {
  id: 5,
  fullName: 'Arta Berisha',
  email: 'arta.berisha@empire-desk.test',
  phoneNumber: '+38970000012',
  photoUrl: null,
  createdAt: null,
  currentMembershipStatus: 'NONE',
  membershipEndDate: null,
  frozenUntil: null,
  hasLogin: false,
};

describe('MemberDetailPage', () => {
  let fixture: ComponentFixture<MemberDetailPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear(); // logged out unless a test logs in
    TestBed.configureTestingModule({
      imports: [MemberDetailPage],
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
    // The visits panel's own request is tested in visits-panel.spec.ts
    backend.match((request) => request.url.endsWith('/visit-days'));
    backend.verify();
    localStorage.clear();
  });

  // Open the page for an id, like the router does for /members/<id>
  async function open(id: string): Promise<void> {
    fixture = TestBed.createComponent(MemberDetailPage);
    fixture.componentRef.setInput('id', id);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  async function answer(body: object | null, status = 200): Promise<void> {
    const request = backend.expectOne(MEMBER_URL);
    if (status === 200) request.flush(body);
    else request.flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();
  }

  it('shows "Loading member…" first, and a link back to the list', async () => {
    await open('5');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Loading member…');
    expect(el.querySelector('a.back')?.getAttribute('href')).toBe('/members');
    await answer(ARTA);
  });

  it('shows the name, email and initials when there is no photo', async () => {
    await open('5');
    await answer(ARTA);

    expect(el.querySelector('h1')?.textContent).toContain('Arta Berisha');
    expect(el.querySelector('a[href="mailto:arta.berisha@empire-desk.test"]')).toBeTruthy();
    expect(el.querySelector('.initials')?.textContent?.trim()).toBe('AB');
    expect(el.querySelector('img')).toBeNull();
  });

  it('links the phone to WhatsApp in a new tab', async () => {
    await open('5');
    await answer(ARTA);

    const link = el.querySelector('a[target="_blank"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://wa.me/38970000012'); // no "+"
    expect(link.getAttribute('rel')).toBe('noopener');
    expect(link.textContent).toContain('opens in a new tab'); // told to screen readers
  });

  it('hides the WhatsApp and Call buttons (and the phone line) when there is no phone', async () => {
    await open('5');
    await answer({ ...ARTA, phoneNumber: null });

    const buttons = Array.from(el.querySelectorAll('.contact')).map((a) => a.textContent?.trim());
    expect(buttons).toEqual(['Email']); // only Email is left
    expect(el.querySelector('a[href^="tel:"]')).toBeNull();
    expect(el.querySelector('.contact-info')?.textContent).not.toContain('Phone');
  });

  it('a walk-in without phone or email: no contact buttons, and says so', async () => {
    await open('5');
    await answer({ ...ARTA, phoneNumber: null, email: null });

    expect(el.querySelectorAll('.contact').length).toBe(0); // no WhatsApp, Call or Email
    expect(el.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(el.querySelector('.contact-info')?.textContent).not.toContain('Email');
    expect(el.textContent).toContain('No phone or email saved.');
  });

  it('has WhatsApp, Call and Email buttons with words, and the phone written for reading', async () => {
    await open('5');
    await answer(ARTA); // phone +38970000012

    const labels = Array.from(el.querySelectorAll('.contact')).map((a) =>
      a.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(labels).toEqual(['WhatsApp (opens in a new tab)', 'Call', 'Email']);
    expect(el.querySelector('a[href="tel:+38970000012"]')).toBeTruthy(); // raw number in the link
    expect(el.querySelector('.contact-info')?.textContent).toContain('+389 70 000 012'); // grouped
    // Icons are decoration: hidden from screen readers
    for (const svg of Array.from(el.querySelectorAll('.contact svg'))) {
      expect(svg.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('shows the badge and "Member since" under the name', async () => {
    await open('5');
    await answer({
      ...ARTA,
      currentMembershipStatus: 'ACTIVE',
      membershipEndDate: '2027-02-28', // ACTIVE always comes with an end date
      createdAt: '2026-11-30T23:30:00Z',
    });

    const meta = el.querySelector('.profile .meta');
    expect(meta?.querySelector('app-membership-badge')?.textContent).toContain('Active');
    // 23:30 UTC on 30 Nov is already 1 December in Skopje
    expect(meta?.textContent).toContain('Member since December 2026');
  });

  it('leaves out "Member since" for members added before the date was saved', async () => {
    await open('5');
    await answer({ ...ARTA, createdAt: null });
    expect(el.textContent).not.toContain('Member since');
  });

  it('shows "Member since" in Albanian and Macedonian too', async () => {
    await open('5');
    await answer({ ...ARTA, createdAt: '2026-12-01T10:00:00Z' });

    TestBed.inject(LanguageService).use('sq');
    await fixture.whenStable();
    expect(el.querySelector('.since')?.textContent).toContain('Anëtar që nga dhjetor 2026');

    TestBed.inject(LanguageService).use('mk');
    await fixture.whenStable();
    expect(el.querySelector('.since')?.textContent).toContain('Член од декември 2026');
  });

  it('shows the photo when there is one, and initials if it fails to load', async () => {
    await open('5');
    await answer({ ...ARTA, photoUrl: 'https://example.com/arta.jpg' });

    const img = el.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://example.com/arta.jpg');

    img.dispatchEvent(new Event('error')); // broken link
    await fixture.whenStable();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.initials')).toBeTruthy();
  });

  it("says the member doesn't exist on a 404", async () => {
    await open('5');
    await answer(null, 404);
    expect(el.querySelector('h1')?.textContent).toContain("This member doesn't exist");
  });

  it('says the member doesn\'t exist for an id like "abc", without asking the backend', async () => {
    await open('abc');
    expect(el.querySelector('h1')?.textContent).toContain("This member doesn't exist");
    // backend.verify(): no request was sent
  });

  it('shows an error with "Try again" for other errors', async () => {
    await open('5');
    await answer(null, 500);

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't load this member.");

    (alert?.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    await answer(ARTA); // a new request was sent
    expect(el.querySelector('h1')?.textContent).toContain('Arta Berisha');
  });

  it('OWNER: after adding a membership, shows the new status without a page reload', async () => {
    loginAs('OWNER');
    const HISTORY_URL = `${MEMBER_URL}/memberships`;
    await open('5');
    await answer(ARTA); // no membership yet
    backend.expectOne(HISTORY_URL).flush([]);
    await fixture.whenStable();
    expect(el.querySelector('.current')?.textContent).toContain('No membership');

    // Fill in and save the form
    const amount = el.querySelector('#amountPaid') as HTMLInputElement;
    amount.value = '1500';
    amount.dispatchEvent(new Event('input'));
    (el.querySelector('app-add-membership button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    // The POST goes to the same address as the history, so match the method too
    backend.expectOne({ method: 'POST', url: HISTORY_URL }).flush({ id: 1 });
    await fixture.whenStable();

    // The page loads the member again (no "Loading member…" flash), then the history
    expect(el.querySelector('[role="status"]')?.textContent).not.toContain('Loading member');
    await answer({ ...ARTA, currentMembershipStatus: 'ACTIVE', membershipEndDate: '2026-12-31' });
    backend.expectOne(HISTORY_URL).flush([]);
    await fixture.whenStable();

    expect(el.querySelector('.profile app-membership-badge')?.textContent).toContain('Active'); // header badge
    expect(el.querySelector('.current')?.textContent).toContain('Ends 31 December 2026');
  });
  describe('Edit details', () => {
    const button = () => el.querySelector<HTMLButtonElement>('#edit-details')!;

    async function openForm(): Promise<void> {
      await open('5');
      await answer(ARTA);
      button().click();
      await fixture.whenStable();
    }

    it('opens the form with the current details and puts the cursor in the name', async () => {
      await open('5');
      await answer(ARTA);
      expect(button().textContent).toContain('Edit details');
      expect(button().getAttribute('aria-expanded')).toBe('false');
      expect(el.querySelector('app-new-member')).toBeNull();

      button().click();
      await fixture.whenStable();
      expect(button().getAttribute('aria-expanded')).toBe('true');
      expect(button().getAttribute('aria-controls')).toBe('edit-form');
      const name = el.querySelector<HTMLInputElement>('#nm-name')!;
      expect(name.value).toBe('Arta Berisha');
      expect(document.activeElement).toBe(name);
    });

    it('closes with Cancel and gives the focus back to the button', async () => {
      await openForm();
      const cancel = [...el.querySelectorAll<HTMLButtonElement>('app-new-member button')].find(
        (b) => b.textContent?.trim() === 'Cancel',
      )!;
      cancel.click();
      await fixture.whenStable();
      expect(el.querySelector('app-new-member')).toBeNull();
      expect(document.activeElement).toBe(button());
    });

    it('shows the saved details right away and says so', async () => {
      await openForm();
      const name = el.querySelector<HTMLInputElement>('#nm-name')!;
      name.value = 'Arta Berisha-Hoxha';
      name.dispatchEvent(new Event('input'));
      el.querySelector<HTMLButtonElement>('app-new-member button[type="submit"]')!.click();
      await fixture.whenStable();

      const request = backend.expectOne({ method: 'PUT', url: MEMBER_URL });
      request.flush({ ...ARTA, fullName: 'Arta Berisha-Hoxha' });
      await fixture.whenStable();

      expect(el.querySelector('h1')?.textContent).toContain('Arta Berisha-Hoxha'); // no reload
      expect(el.querySelector('app-new-member')).toBeNull();
      expect(el.querySelector('.saved')?.textContent).toContain('Details saved.');
      expect(document.activeElement).toBe(button());
    });
  });
});
