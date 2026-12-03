import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../../environments/environment';
import { inOneHour, LOGIN_URL } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { InfoService } from '../../shared/info.service';
import { LoginPage } from './login';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let el: HTMLElement; // the page's HTML
  let backend: HttpTestingController; // fake server: we decide what it answers

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LoginPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    backend.verify(); // no unexpected HTTP calls were made
    localStorage.clear();
  });

  // Helpers: type into a field, press "Log in", find things
  function type(id: string, value: string): void {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input')); // tells the form the value changed
  }
  async function submit(): Promise<void> {
    (el.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
  }
  const button = () => el.querySelector('button[type="submit"]') as HTMLButtonElement;
  const alertText = () => el.querySelector('[role="alert"]')?.textContent?.trim();

  // Fill in a valid form and send it; returns the caught HTTP request
  async function sendValidForm() {
    type('email', 'owner@empire-desk.test');
    type('password', 'secret');
    await submit();
    return backend.expectOne(LOGIN_URL);
  }

  it('has the logo, a title and labelled fields', () => {
    expect(el.querySelector('img')?.getAttribute('src')).toBe('empire-logo.png');
    expect(el.querySelector('h1')?.textContent).toContain('Log in');
    expect(el.querySelector('label[for="email"]')?.textContent).toContain('Email');
    expect(el.querySelector('label[for="password"]')?.textContent).toContain('Password');
  });

  it('links to the sign-up page', () => {
    expect(el.querySelector('a[href="/signup"]')?.textContent).toContain('Create an account');
  });

  it('shows "required" errors for an empty form and sends nothing', async () => {
    await submit();

    expect(el.querySelector('#email-error')?.textContent).toContain('Enter your email.');
    expect(el.querySelector('#password-error')?.textContent).toContain('Enter your password.');
    // Linked to the inputs, so screen readers read them
    const email = el.querySelector('#email') as HTMLInputElement;
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe('email-error');
    // backend.verify() in afterEach checks that no request was sent
  });

  it('moves focus to the first wrong field', async () => {
    document.body.appendChild(el); // focus only works inside the page
    await submit();
    expect(document.activeElement?.id).toBe('email');
    el.remove();
  });

  it('shows an error for an invalid email', async () => {
    type('email', 'not-an-email');
    type('password', 'secret');
    await submit();

    expect(el.querySelector('#email-error')?.textContent).toContain('Enter a valid email');
    expect(el.querySelector('#password-error')).toBeNull(); // password is fine
  });

  it('shows "Logging in…" and disables the button while waiting', async () => {
    const request = await sendValidForm();

    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain('Logging in…');

    request.flush(null, { status: 401, statusText: 'Unauthorized' }); // answer, so the test ends cleanly
  });

  it('shows "wrong email or password" on a 401 and lets the user try again', async () => {
    const request = await sendValidForm();
    request.flush(null, { status: 401, statusText: 'Unauthorized' }); // empty body, like the backend
    await fixture.whenStable();

    expect(alertText()).toBe('Wrong email or password.');
    expect(button().disabled).toBe(false);
    expect(button().textContent).toContain('Log in');
  });

  it('shows "can\'t reach the server" when there is no answer (status 0)', async () => {
    const request = await sendValidForm();
    request.error(new ProgressEvent('error')); // network failure = status 0
    await fixture.whenStable();

    expect(alertText()).toBe("Can't reach the server, try again.");
  });

  it('shows a clear message for a rejected account (403)', async () => {
    const request = await sendValidForm();
    request.flush(null, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();

    expect(alertText()).toBe('This account was not approved. Please ask at the front desk.');
  });

  it('shows a general message for other errors', async () => {
    const request = await sendValidForm();
    request.flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(alertText()).toBe('Something went wrong. Try again in a moment.');
  });

  it('can show the password with the eye button without sending the form', async () => {
    type('password', 'secret');
    (el.querySelector('app-password-toggle button') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect((el.querySelector('#password') as HTMLInputElement).type).toBe('text');
    expect(el.querySelector('#email-error')).toBeNull(); // form was not submitted
    // backend.verify() in afterEach checks that nothing was sent
  });

  it('hides the password again when the form is submitted', async () => {
    (el.querySelector('app-password-toggle button') as HTMLButtonElement).click(); // show
    await fixture.whenStable();

    const request = await sendValidForm();
    expect((el.querySelector('#password') as HTMLInputElement).type).toBe('password');

    request.flush(null, { status: 401, statusText: 'Unauthorized' }); // finish the request
  });

  it('goes to the start page of the role after a successful login', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    const request = await sendValidForm();

    // What the user typed is sent to the backend
    expect(request.request.body).toEqual({ email: 'owner@empire-desk.test', password: 'secret' });
    request.flush({ token: 'abc', expiresAt: inOneHour(), role: 'DESK', status: 'ACTIVE' });

    expect(navigate).toHaveBeenCalledWith('/desk');
  });

  it('says it is a demo when the app runs in demo mode', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.demo-label')).toBeNull(); // normal mode: nothing

    TestBed.inject(InfoService).load(); // what the app does when it starts
    backend.expectOne(`${environment.apiUrl}/api/info`).flush({ demoMode: true });
    await fixture.whenStable();
    const label = el.querySelector('.demo-label');
    expect(label?.textContent).toContain('Demo: all people and numbers are invented.');
    expect(label?.getAttribute('role')).toBe('note');
  });

  it('says it in Albanian and Macedonian too', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    TestBed.inject(InfoService).load();
    backend.expectOne(`${environment.apiUrl}/api/info`).flush({ demoMode: true });
    TestBed.inject(TranslateService).use('sq');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.demo-label')?.textContent).toContain(
      'Demo: të gjithë personat dhe numrat janë të shpikur.',
    );
    TestBed.inject(TranslateService).use('mk');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.demo-label')?.textContent).toContain(
      'Демо: сите луѓе и бројки се измислени.',
    );
  });
});
