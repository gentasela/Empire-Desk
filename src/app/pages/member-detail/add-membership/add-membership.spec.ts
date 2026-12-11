import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { provideTestTranslations } from '../../../../testing/translations';
import { todayInGym } from '../../../logic/membership';
import { InfoService } from '../../../shared/info.service';
import { AddMembership } from './add-membership';

const CREATE_URL = `${environment.apiUrl}/api/members/5/memberships`;
const INFO_URL = `${environment.apiUrl}/api/info`;

describe('AddMembership', () => {
  let fixture: ComponentFixture<AddMembership>;
  let el: HTMLElement;
  let backend: HttpTestingController;
  let savedCount: number; // how often (saved) was emitted

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [AddMembership],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AddMembership);
    fixture.componentRef.setInput('memberId', 5);
    savedCount = 0;
    fixture.componentInstance.saved.subscribe(() => savedCount++);
    el = fixture.nativeElement;
    document.body.appendChild(el); // focus only works inside the page
    await fixture.whenStable();
  });

  afterEach(() => {
    el.remove();
    backend.verify(); // nothing unexpected was sent
  });

  // Helpers
  function field(id: string): HTMLInputElement & HTMLSelectElement {
    return el.querySelector(`#${id}`) as HTMLInputElement & HTMLSelectElement;
  }
  function type(id: string, value: string): void {
    field(id).value = value;
    field(id).dispatchEvent(new Event(id === 'plan' ? 'change' : 'input'));
  }
  async function save(): Promise<void> {
    button().click();
    await fixture.whenStable();
  }
  const button = () => el.querySelector('button[type="submit"]') as HTMLButtonElement;
  const errorOf = (id: string) => el.querySelector(`#${id}-error`)?.textContent?.trim();

  // The price list arrives from GET /api/info (the app asks for it when it starts)
  async function pricesArrive(): Promise<void> {
    TestBed.inject(InfoService).load();
    backend.expectOne(INFO_URL).flush({
      demoMode: false,
      prices: { MONTH_1: 1500, MONTHS_3: 4000, MONTHS_6: 7500, MONTHS_12: 14000 },
    });
    await fixture.whenStable();
  }

  it('has labelled fields, the four plans and today as the start date', () => {
    for (const id of ['plan', 'startDate', 'amountPaid']) {
      expect(el.querySelector(`label[for="${id}"]`), id).toBeTruthy();
    }
    const options = Array.from(field('plan').querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['1 month', '3 months', '6 months', '12 months']);
    expect(field('startDate').value).toBe(todayInGym(new Date()));
  });

  it('has a text amount field (no arrows) that still opens the number keys on phones', () => {
    expect(field('amountPaid').getAttribute('type')).toBe('text');
    expect(field('amountPaid').getAttribute('inputmode')).toBe('numeric');
  });

  it('reads "1 500" as 1500', async () => {
    type('amountPaid', '1 500');
    await save();
    expect(backend.expectOne(CREATE_URL).request.body.amountPaid).toBe(1500); // a number, not text
  });

  it('needs an amount and sends nothing without it', async () => {
    await save();
    expect(errorOf('amountPaid')).toBe('Enter the amount paid.');
    expect(field('amountPaid').getAttribute('aria-invalid')).toBe('true');
    expect(field('amountPaid').getAttribute('aria-describedby')).toBe(
      'amount-hint amountPaid-error',
    );
    expect(document.activeElement?.id).toBe('amountPaid'); // focus on the wrong field
  });

  it('refuses negative and decimal amounts', async () => {
    type('amountPaid', '-5');
    await save();
    expect(errorOf('amountPaid')).toBe("The amount can't be negative.");

    type('amountPaid', '1500.5');
    await fixture.whenStable();
    expect(errorOf('amountPaid')).toBe('Enter whole denars with digits only, e.g. 1500.');
  });

  it('needs a start date', async () => {
    type('startDate', '');
    type('amountPaid', '1500');
    await save();
    expect(errorOf('startDate')).toBe('Choose a start date.');
  });

  it('saves: "Saving…" while waiting, then a message, a clean form and (saved)', async () => {
    type('plan', 'MONTHS_3');
    type('startDate', '2026-12-01');
    type('amountPaid', '4500');
    await save();

    const request = backend.expectOne(CREATE_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      plan: 'MONTHS_3',
      startDate: '2026-12-01',
      amountPaid: 4500,
    });
    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain('Saving…');

    request.flush({ id: 9 });
    await fixture.whenStable();

    expect(el.querySelector('[role="status"]')?.textContent).toContain('Membership added.');
    expect(savedCount).toBe(1); // the page will reload
    expect(field('amountPaid').value).toBe(''); // ready for the next one
    expect(field('plan').value).toBe('MONTH_1');
    expect(errorOf('amountPaid')).toBeUndefined(); // no "required" error after the reset
    expect(button().disabled).toBe(false);
  });

  it('shows a clear error when saving fails, and keeps what was typed', async () => {
    type('amountPaid', '1500');
    await save();
    backend.expectOne(CREATE_URL).flush(null, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Check the fields and try again.',
    );
    expect(field('amountPaid').value).toBe('1500');
    expect(savedCount).toBe(0);
    expect(button().disabled).toBe(false); // can try again
  });

  it('says "can\'t reach the server" when there is no answer', async () => {
    type('amountPaid', '1500');
    await save();
    backend.expectOne(CREATE_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Can't reach the server");
  });

  // ---- The amount from the price list ----

  it('fills in the price of the plan, and the new price when the plan changes', async () => {
    await pricesArrive();
    expect(field('amountPaid').value).toBe('1500'); // 1 month
    expect(el.textContent).toContain('From the price list – change it for a discount.');

    type('plan', 'MONTHS_6');
    await fixture.whenStable();
    expect(field('amountPaid').value).toBe('7500');

    type('amountPaid', '6000'); // a discount: the owner can still change it
    await save();
    const request = backend.expectOne(CREATE_URL);
    expect(request.request.body.amountPaid).toBe(6000);
    request.flush({ id: 1 });
    await fixture.whenStable();
    expect(field('amountPaid').value).toBe('1500'); // ready for the next one: 1 month again
  });

  it('keeps an amount that was typed before the price list arrived', async () => {
    type('amountPaid', '1200');
    await pricesArrive();
    expect(field('amountPaid').value).toBe('1200');
  });
});
