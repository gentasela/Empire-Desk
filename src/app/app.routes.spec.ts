import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { environment } from '../environments/environment';
import { loginAs } from '../testing/auth';
import { TranslateService } from '@ngx-translate/core';
import { provideTestTranslations } from '../testing/translations';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { TranslatedTitleStrategy } from './shared/translated-title.strategy';

describe('App routes', () => {
  // A mini app with a router outlet. Only ONE is allowed per test,
  // so it's made on the first visit and reused for the next ones.
  let harness: RouterTestingHarness | undefined;

  beforeEach(() => {
    harness = undefined; // a new one for every test
    localStorage.clear(); // start logged out
    // Use the REAL routes, configured the same way as in app.config.ts
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
        provideTestTranslations(),
        provideHttpClient(), // AuthService (used by the guards) needs HttpClient
        provideHttpClientTesting(), // fake server for loginAs()
      ],
    });
  });

  afterEach(() => localStorage.clear());

  // Helper: go to an address and return the page's HTML
  async function visit(url: string): Promise<HTMLElement> {
    harness ??= await RouterTestingHarness.create(); // create only if we don't have one yet
    await harness.navigateByUrl(url); // navigate and wait for the lazy page to load
    return harness.routeNativeElement as HTMLElement;
  }

  it('loads the member with the id from the address', async () => {
    loginAs('OWNER');
    await visit('/members/5');
    // The ":id" reached the page: it asks the backend for member 5
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/api/members/5`);
  });

  it('puts the translated page name in the browser tab', async () => {
    await visit('/login');
    TestBed.tick(); // let the title effect run
    expect(document.title).toBe('Log in · Empire Desk');

    TestBed.inject(TranslateService).use('mk'); // switch language
    TestBed.tick();
    expect(document.title).toBe('Најава · Empire Desk'); // tab updates too
  });

  it('shows the not-found page for an unknown address', async () => {
    const el = await visit('/this-does-not-exist');
    expect(el.querySelector('h1')?.textContent).toContain('Page not found');
  });

  it('shows the landing page on "/" (no redirect to /login)', async () => {
    const el = await visit('/');
    expect(el.querySelector('h1')?.textContent).toContain('Iron.');
  });

  // ---- Guards: who may open which page ----

  // Helper: try to open an address, return where we really ended up
  async function landOn(url: string): Promise<string> {
    await visit(url);
    return TestBed.inject(Router).url;
  }

  it('sends a logged-out user from a protected page to /login', async () => {
    for (const url of ['/members', '/members/5', '/desk', '/stats', '/reminders', '/me']) {
      expect(await landOn(url), url).toBe('/login');
    }
  });

  it('keeps the landing page, /login, /signup and /busy public', async () => {
    expect(await landOn('/')).toBe('/');
    expect(await landOn('/login')).toBe('/login');
    expect(await landOn('/signup')).toBe('/signup');
    expect(await landOn('/busy')).toBe('/busy');
  });

  it('lets the OWNER open members, desk, stats and reminders, but not /me', async () => {
    loginAs('OWNER');
    expect(await landOn('/members')).toBe('/members');
    expect(await landOn('/members/5')).toBe('/members/5');
    expect(await landOn('/desk')).toBe('/desk');
    expect(await landOn('/stats')).toBe('/stats');
    expect(await landOn('/reminders')).toBe('/reminders');
    expect(await landOn('/me')).toBe('/members'); // back to the owner's start page
  });

  it('lets DESK open members and desk, but not stats', async () => {
    loginAs('DESK');
    expect(await landOn('/members/5')).toBe('/members/5');
    expect(await landOn('/desk')).toBe('/desk');
    expect(await landOn('/stats')).toBe('/desk'); // back to the desk
    expect(await landOn('/reminders')).toBe('/desk');
    expect(await landOn('/me')).toBe('/desk');
  });

  it('lets a MEMBER open only /me', async () => {
    loginAs('MEMBER');
    expect(await landOn('/me')).toBe('/me');
    expect(await landOn('/members')).toBe('/me');
    expect(await landOn('/desk')).toBe('/me');
    expect(await landOn('/stats')).toBe('/me');
    expect(await landOn('/reminders')).toBe('/me');
  });

  it('treats a PENDING member like any member: only /me', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    expect(await landOn('/me')).toBe('/me');
    expect(await landOn('/members')).toBe('/me');
    expect(await landOn('/stats')).toBe('/me');
  });
});
