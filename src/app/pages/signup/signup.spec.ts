import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { inOneHour, LOGIN_URL } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { SignupPage } from './signup';

const REGISTER_URL = `${environment.apiUrl}/api/auth/register`;

describe('SignupPage', () => {
  let fixture: ComponentFixture<SignupPage>;
  let el: HTMLElement; // the page's HTML
  let backend: HttpTestingController; // fake server

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [SignupPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SignupPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    backend.verify(); // no unexpected HTTP calls
    localStorage.clear();
  });

  // Helpers
  function type(id: string, value: string): void {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  async function submit(): Promise<void> {
    button().click();
    await fixture.whenStable();
  }
  const button = () => el.querySelector('button[type="submit"]') as HTMLButtonElement;
  const errorOf = (id: string) => el.querySelector(`#${id}-error`)?.textContent?.trim();
  const alertText = () => el.querySelector('[role="alert"]')?.textContent?.trim();

  // A complete, valid form (phone typed with spaces, like people do)
  function fillValidForm(phone = '+389 70 000 013'): void {
    type('fullName', 'Emma Wilson');
    type('email', 'emma.wilson@empire-desk.test');
    type('phone', phone);
    type('password', 'long-enough-1');
    type('repeat', 'long-enough-1');
  }

  it('has labelled fields and a link to the login page', () => {
    for (const id of ['fullName', 'email', 'phone', 'password', 'repeat']) {
      expect(el.querySelector(`label[for="${id}"]`), id).toBeTruthy();
    }
    expect(el.querySelector('a[href="/login"]')?.textContent).toContain('Log in');
  });

  it('shows "required" errors for an empty form, but not for the optional phone', async () => {
    await submit();

    expect(errorOf('fullName')).toBe('Enter your full name.');
    expect(errorOf('email')).toBe('Enter your email.');
    expect(errorOf('password')).toBe('Choose a password.');
    expect(errorOf('repeat')).toBe('Repeat the password.');
    expect(errorOf('phone')).toBeUndefined(); // optional
    // backend.verify(): nothing was sent
  });

  it('links the phone hint and error to the input for screen readers', async () => {
    fillValidForm('070000013'); // no country code
    await submit();

    const phone = el.querySelector('#phone') as HTMLInputElement;
    expect(errorOf('phone')).toContain('country code');
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    expect(phone.getAttribute('aria-describedby')).toBe('phone-hint phone-error');
  });

  it('refuses an invalid email and a short password', async () => {
    fillValidForm();
    type('email', 'not-an-email');
    type('password', 'short');
    type('repeat', 'short');
    await submit();

    expect(errorOf('email')).toContain('valid email');
    expect(errorOf('password')).toBe('The password needs at least 10 characters.');
  });

  it('shows an error when the passwords are different', async () => {
    fillValidForm();
    type('repeat', 'something-else');
    await submit();

    expect(errorOf('repeat')).toBe("The passwords don't match.");
  });

  it('moves focus to the first wrong field', async () => {
    document.body.appendChild(el); // focus only works inside the page
    fillValidForm();
    type('email', '');
    await submit();

    expect(document.activeElement?.id).toBe('email');
    el.remove();
  });

  it('shows "this email already has an account" on a 409', async () => {
    fillValidForm();
    await submit();
    backend.expectOne(REGISTER_URL).flush(null, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(alertText()).toBe('This email already has an account. Log in instead.');
    expect(button().disabled).toBe(false); // can try again
  });

  it('shows "can\'t reach the server" when there is no answer', async () => {
    fillValidForm();
    await submit();
    backend.expectOne(REGISTER_URL).error(new ProgressEvent('error')); // status 0
    await fixture.whenStable();

    expect(alertText()).toBe("Can't reach the server, try again.");
  });

  it('signs up, logs in automatically and opens /me', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    fillValidForm();
    await submit();

    expect(button().disabled).toBe(true); // waiting
    expect(button().textContent).toContain('Creating account…');

    // 1. Sign-up: phone without spaces, and NO role in the request
    const register = backend.expectOne(REGISTER_URL);
    expect(register.request.body).toEqual({
      fullName: 'Emma Wilson',
      email: 'emma.wilson@empire-desk.test',
      phoneNumber: '+38970000013',
      password: 'long-enough-1',
    });
    register.flush({
      id: 7,
      email: 'emma.wilson@empire-desk.test',
      role: 'MEMBER',
      status: 'PENDING',
    });

    // 2. Then the automatic login with the same email and password
    const login = backend.expectOne(LOGIN_URL);
    expect(login.request.body).toEqual({
      email: 'emma.wilson@empire-desk.test',
      password: 'long-enough-1',
    });
    login.flush({ token: 'abc', expiresAt: inOneHour(), role: 'MEMBER', status: 'PENDING' });

    expect(navigate).toHaveBeenCalledWith('/me');
  });

  it('sends null when the phone is left empty', async () => {
    fillValidForm('');
    await submit();

    const register = backend.expectOne(REGISTER_URL);
    expect(register.request.body.phoneNumber).toBeNull();
    register.flush(null, { status: 500, statusText: 'Error' }); // finish the request
  });
});
