import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { provideTestTranslations } from '../../../testing/translations';
import { Reminder } from '../../logic/reminders';
import { LanguageService } from '../../shared/language.service';
import { RemindersPage } from './reminders';

const LIST_URL = `${environment.apiUrl}/api/reminders`;
const markUrl = (membershipId: number) =>
  `${environment.apiUrl}/api/memberships/${membershipId}/reminders`;

// Three members: one ending soon (reminded before), one ended, one without a phone
const ARTA: Reminder = {
  memberId: 1,
  membershipId: 11,
  fullName: 'Arta Berisha',
  phoneNumber: '+389 70 000 012',
  email: 'arta.berisha@empire-desk.test',
  endDate: '2026-12-31',
  daysLeft: 3,
  lastRemindedAt: null,
};
const DAVID: Reminder = {
  memberId: 2,
  membershipId: 12,
  fullName: 'David Turner',
  phoneNumber: '+38970000013',
  email: 'david.turner@empire-desk.test',
  endDate: '2026-11-28',
  daysLeft: -2,
  lastRemindedAt: null,
};
const ELENA: Reminder = {
  memberId: 3,
  membershipId: 13,
  fullName: 'Elena Ristova',
  phoneNumber: null,
  email: 'elena.ristova@empire-desk.test',
  endDate: '2026-12-04',
  daysLeft: 1,
  lastRemindedAt: null,
};

describe('RemindersPage', () => {
  let fixture: ComponentFixture<RemindersPage>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [RemindersPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(LanguageService).use('en'); // the app's language: the message starts in it
    fixture = TestBed.createComponent(RemindersPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => backend.verify());

  async function flush(list: Reminder[]): Promise<void> {
    backend.expectOne(LIST_URL).flush(list);
    await fixture.whenStable();
  }

  const rows = () => [...el.querySelectorAll('li.row')] as HTMLElement[];
  const rowText = (row: HTMLElement) => row.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const link = (row: HTMLElement) => row.querySelector('a') as HTMLAnchorElement;
  const pickLanguage = async (code: string) => {
    const radio = el.querySelector(`input[value="${code}"]`) as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };

  // ---- States ----

  it('shows "Loading…", then one row per member', async () => {
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Loading reminders…');
    await flush([ARTA, DAVID, ELENA]);
    expect(rows().length).toBe(3);
  });

  it('says when there is nobody to remind', async () => {
    await flush([]);
    expect(el.textContent).toContain('Nobody to remind 🎉');
    expect(rows().length).toBe(0);
  });

  it('shows an error with "Try again"', async () => {
    backend.expectOne(LIST_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't load the reminders.",
    );
    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await flush([ARTA]);
    expect(rows().length).toBe(1);
  });

  // ---- Rows ----

  it('says "Ends in …" or "Ended … ago", and when the member was reminded', async () => {
    const remindedYesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await flush([{ ...ARTA, lastRemindedAt: remindedYesterday }, DAVID, ELENA]);
    expect(rowText(rows()[0])).toContain('Arta Berisha');
    expect(rowText(rows()[0])).toContain('Ends in 3 days');
    expect(rowText(rows()[0])).toContain('Reminded yesterday');
    expect(rowText(rows()[1])).toContain('Ended 2 days ago');
    expect(rowText(rows()[1])).not.toContain('Reminded'); // never reminded
    expect(rowText(rows()[2])).toContain('Ends tomorrow');
  });

  it('"Send WhatsApp" opens wa.me with the digits and the message, in a new tab', async () => {
    await flush([ARTA]);
    const whatsapp = link(rows()[0]);
    expect(whatsapp.textContent).toContain('Send WhatsApp');
    expect(whatsapp.getAttribute('target')).toBe('_blank');
    expect(whatsapp.getAttribute('rel')).toContain('noopener');
    const href = whatsapp.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/38970000012?text=')).toBe(true);
    expect(decodeURIComponent(href.split('?text=')[1])).toBe(
      'Hi Arta, your Empire Gym membership ends on 31 December. You can renew at the front desk. ' +
        'See you at the gym! 💪 – Empire Gym, Debar',
    );
    // Screen readers hear who it is for, and that it opens a new tab
    expect(whatsapp.querySelector('.visually-hidden')?.textContent).toContain('Arta Berisha');
  });

  it('offers Email when there is no phone', async () => {
    await flush([ELENA]);
    expect(rowText(rows()[0])).toContain('No phone');
    const email = link(rows()[0]);
    expect(email.textContent).toContain('Email');
    expect(email.getAttribute('href')).toBe(
      'mailto:elena.ristova@empire-desk.test?subject=' +
        encodeURIComponent('Your Empire Gym membership') +
        '&body=' +
        encodeURIComponent(
          'Hi Elena, your Empire Gym membership ends on 4 December. You can renew at the front desk. ' +
            'See you at the gym! 💪 – Empire Gym, Debar',
        ),
    );
  });

  it('says "tell them at the desk" when there is neither phone nor email', async () => {
    await flush([{ ...ELENA, email: null }]);
    expect(rowText(rows()[0])).toContain('No phone or email – tell them at the desk');
    expect(rows()[0].querySelector('a')).toBeNull(); // nothing to open
  });

  // ---- Message language ----

  it('starts with the app language and lets the owner pick another one', async () => {
    await flush([DAVID]);
    expect((el.querySelector('input[value="en"]') as HTMLInputElement).checked).toBe(true);
    expect(el.querySelector('legend')?.textContent).toContain('Message language');

    await pickLanguage('sq');
    let text = decodeURIComponent(link(rows()[0]).getAttribute('href')!.split('?text=')[1]);
    expect(text).toContain('Përshëndetje David');
    expect(text).toContain('ka mbaruar më 28 nëntor'); // ended

    await pickLanguage('mk');
    text = decodeURIComponent(link(rows()[0]).getAttribute('href')!.split('?text=')[1]);
    expect(text).toContain('Здраво David');
    expect(rowText(rows()[0])).toContain('Ended 2 days ago'); // the page itself stays in English
  });

  it('uses the app language for the page texts', async () => {
    TestBed.inject(LanguageService).use('mk');
    await flush([ARTA]);
    expect(rowText(rows()[0])).toContain('Истекува за 3 дена');
    expect(link(rows()[0]).textContent).toContain('Испрати WhatsApp');
  });

  // ---- Marking "reminded" ----

  // Click a link without really leaving the test page (the real browser would open WhatsApp)
  function click(anchor: HTMLAnchorElement): void {
    anchor.addEventListener('click', (event) => event.preventDefault(), { once: true });
    anchor.click();
  }

  it('opening WhatsApp marks the member as reminded', async () => {
    await flush([ARTA]);
    click(link(rows()[0]));
    const mark = backend.expectOne(markUrl(11));
    expect(mark.request.method).toBe('POST');
    mark.flush({ membershipId: 11, remindedAt: new Date().toISOString() });
    await fixture.whenStable();
    expect(rowText(rows()[0])).toContain('Reminded today');
  });

  it('opening the email marks the member as reminded too', async () => {
    await flush([ELENA]);
    click(link(rows()[0]));
    backend
      .expectOne(markUrl(13))
      .flush({ membershipId: 13, remindedAt: new Date().toISOString() });
    await fixture.whenStable();
    expect(rowText(rows()[0])).toContain('Reminded today');
  });

  it('says so when "reminded" could not be saved', async () => {
    await flush([ARTA]);
    click(link(rows()[0]));
    backend.expectOne(markUrl(11)).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(rows()[0].querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't save the reminder.",
    );

    click(link(rows()[0])); // the owner opens it again: this time it works
    backend
      .expectOne(markUrl(11))
      .flush({ membershipId: 11, remindedAt: new Date().toISOString() });
    await fixture.whenStable();
    expect(rows()[0].querySelector('[role="alert"]')).toBeNull();
  });
});
