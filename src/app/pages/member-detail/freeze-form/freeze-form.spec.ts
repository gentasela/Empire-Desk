import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TranslateService } from '@ngx-translate/core';
import { provideTestTranslations } from '../../../../testing/translations';
import { LanguageService } from '../../../shared/language.service';
import { FreezeForm } from './freeze-form';

const FREEZE_URL = `${environment.apiUrl}/api/memberships/2/freezes`;

describe('FreezeForm', () => {
  let fixture: ComponentFixture<FreezeForm>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  let saved: number; // how often (saved) was emitted
  let cancelled: number;

  // "Today" is Thursday 3 December 2026 in Skopje. Only Date is fake: Angular's
  // timers stay real, so whenStable() works.
  // The membership runs 20 November – 19 December 2026 (both included).
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-03T10:00:00Z') });
    TestBed.configureTestingModule({
      imports: [FreezeForm],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FreezeForm);
    TestBed.inject(LanguageService).use('en');
    fixture.componentRef.setInput('membership', {
      id: 2,
      startDate: '2026-11-20',
      endDate: '2026-12-19',
    });
    saved = 0;
    cancelled = 0;
    fixture.componentInstance.saved.subscribe(() => saved++);
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    el = fixture.nativeElement;
    document.body.appendChild(el); // focus only works inside the page
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers();
    el.remove();
    backend.verify();
  });

  const field = (id: string) => el.querySelector(`#${id}`) as HTMLInputElement;
  function type(id: string, value: string): void {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
  }
  const submit = () => el.querySelector('button[type="submit"]') as HTMLButtonElement;
  async function save(): Promise<void> {
    submit().click();
    await fixture.whenStable();
  }
  const errorOf = (id: string) => el.querySelector(`#${id}-error`)?.textContent?.trim();

  it('starts today, with labelled fields and the focus in the first one', () => {
    expect(field('freezeStart').value).toBe('2026-12-03');
    expect(el.querySelector('label[for="freezeStart"]')).toBeTruthy();
    expect(el.querySelector('label[for="freezeDays"]')).toBeTruthy();
    expect(document.activeElement?.id).toBe('freezeStart');
  });

  it('needs 1 to 60 whole days', async () => {
    await save();
    expect(errorOf('freezeDays')).toBe('Enter the number of days.');

    for (const [typed, message] of [
      ['0', 'A freeze is 1 to 60 days.'],
      ['61', 'A freeze is 1 to 60 days.'],
      ['2.5', 'Enter whole days.'],
      ['abc', 'Enter whole days.'], // a text field: letters can be typed, our rule refuses them
    ]) {
      type('freezeDays', typed);
      await fixture.whenStable();
      expect(errorOf('freezeDays'), typed).toBe(message);
    }
    // backend.verify(): nothing was sent
  });

  it('needs a start date', async () => {
    type('freezeStart', '');
    type('freezeDays', '10');
    await save();
    expect(errorOf('freezeStart')).toBe('Choose the first frozen day.');
  });

  it('shows the chosen date in words under the field (Safari may show 06/10/2027)', async () => {
    expect(field('freezeStart').getAttribute('aria-describedby')).toBe('freezeStart-words');
    expect(el.querySelector('#freezeStart-words')?.textContent?.trim()).toBe(
      'Thursday, 3 December 2026',
    );
    type('freezeStart', '2026-12-19');
    await fixture.whenStable();
    expect(el.querySelector('#freezeStart-words')?.textContent?.trim()).toBe(
      'Saturday, 19 December 2026',
    );
  });

  it('only offers days the membership runs (min/max on the date field)', () => {
    expect(field('freezeStart').min).toBe('2026-11-20');
    expect(field('freezeStart').max).toBe('2026-12-19');
  });

  it('refuses a first frozen day outside the membership, with a clear message', async () => {
    type('freezeDays', '10');
    for (const typed of ['2026-11-19', '2026-12-20', '2027-06-10']) {
      type('freezeStart', typed);
      await save();
      expect(errorOf('freezeStart'), typed).toBe(
        'The first frozen day must be between 20 November 2026 and 19 December 2026, while the membership runs.',
      );
      expect(field('freezeStart').getAttribute('aria-invalid'), typed).toBe('true');
    }
    // The first and the last day are fine
    for (const typed of ['2026-11-20', '2026-12-19']) {
      type('freezeStart', typed);
      await fixture.whenStable();
      expect(errorOf('freezeStart'), typed).toBeUndefined();
    }
    // backend.verify(): nothing was sent for the wrong days
  });

  it('saves: "Saving…" while waiting, then (saved)', async () => {
    type('freezeStart', '2026-12-01');
    type('freezeDays', '10');
    await save();

    const request = backend.expectOne(FREEZE_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ startDate: '2026-12-01', days: 10 });
    expect(submit().disabled).toBe(true);
    expect(submit().textContent).toContain('Saving…');

    request.flush({ id: 2 });
    await fixture.whenStable();
    expect(saved).toBe(1);
  });

  it('explains a 400 (overlap, renewed, not active) and keeps the values', async () => {
    type('freezeDays', '10');
    await save();
    backend.expectOne(FREEZE_URL).flush(null, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "This freeze isn't possible for these dates.",
    );
    expect(field('freezeDays').value).toBe('10');
    expect(submit().disabled).toBe(false);
    expect(saved).toBe(0);
  });

  it('shows the exact reason when the backend sends a code', async () => {
    type('freezeDays', '10');
    await save();
    backend.expectOne(FREEZE_URL).flush(
      {
        status: 400,
        message: 'This member already has a later membership',
        code: 'FREEZE_LATER_MEMBERSHIP',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "This member already has a later membership, so this one can't be frozen.",
    );
  });

  it('shows the exact reason in Macedonian too', async () => {
    TestBed.inject(TranslateService).use('mk');
    type('freezeDays', '10');
    await save();
    backend
      .expectOne(FREEZE_URL)
      .flush({ status: 400, code: 'FREEZE_OVERLAP' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Ова замрзнување се преклопува со друго замрзнување на оваа членарина.',
    );
  });

  it('"Cancel" closes without sending anything', async () => {
    const cancel = el.querySelector('button.button-outline') as HTMLButtonElement;
    cancel.click();
    expect(cancelled).toBe(1);
  });
});
