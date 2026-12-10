import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { inOneHour, LOGIN_URL, loginAs } from '../../testing/auth';
import { AuthService } from './auth.service';

const STORAGE_KEY = 'empire-desk.session';
const ME_URL = `${environment.apiUrl}/api/auth/me`;

describe('AuthService', () => {
  beforeEach(() => {
    localStorage.clear(); // every test starts logged out
    TestBed.configureTestingModule({
      // provideHttpClientTesting: HTTP calls are caught, nothing goes to a real server
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
  });

  afterEach(() => localStorage.clear());

  it('starts logged out', () => {
    const auth = TestBed.inject(AuthService);
    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.user()).toBeNull();
  });

  it('sends email and password, then saves the session', () => {
    const auth = TestBed.inject(AuthService);
    let role = '';
    auth.login('owner@empire-desk.test', 'pw').subscribe((r) => (role = r));

    const request = TestBed.inject(HttpTestingController).expectOne(LOGIN_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'owner@empire-desk.test', password: 'pw' });
    request.flush({ token: 'abc', expiresAt: inOneHour(), role: 'OWNER', status: 'ACTIVE' });

    expect(role).toBe('OWNER'); // the caller gets the role
    expect(auth.user()).toEqual({
      email: 'owner@empire-desk.test',
      role: 'OWNER',
      status: 'ACTIVE',
    });
    expect(auth.token()).toBe('abc');
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"token":"abc"'); // remembered
  });

  it('restores a saved session on startup', () => {
    const saved = {
      token: 'abc',
      expiresAt: inOneHour(),
      email: 'elira.shala@empire-desk.test',
      role: 'DESK',
      status: 'ACTIVE',
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); // before the service starts

    const auth = TestBed.inject(AuthService);
    expect(auth.user()).toEqual({
      email: 'elira.shala@empire-desk.test',
      role: 'DESK',
      status: 'ACTIVE',
    });
  });

  it('ignores an expired saved session on startup', () => {
    const saved = {
      token: 'abc',
      expiresAt: '2020-01-01T00:00:00Z',
      email: 'elira.shala@empire-desk.test',
      role: 'DESK',
      status: 'ACTIVE',
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));

    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
  });

  it('logout forgets the session and goes to /login', () => {
    loginAs('MEMBER');
    const auth = TestBed.inject(AuthService);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    auth.logout();

    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('logout ends the person\'s "Tell me when it\'s quiet"', () => {
    loginAs('MEMBER');
    localStorage.setItem('empire-desk.quiet-watch', '{"until":1,"hours":1,"owner":"x"}');
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true); // no real page change
    TestBed.inject(AuthService).logout();
    expect(localStorage.getItem('empire-desk.quiet-watch')).toBeNull();
  });

  it('refuses a role it does not know', () => {
    const auth = TestBed.inject(AuthService);
    let failed = false;
    auth.login('elira.shala@empire-desk.test', 'pw').subscribe({ error: () => (failed = true) });

    TestBed.inject(HttpTestingController)
      .expectOne(LOGIN_URL)
      .flush({ token: 'abc', expiresAt: inOneHour(), role: 'ADMIN', status: 'ACTIVE' });

    expect(failed).toBe(true);
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('keeps the PENDING status from the login answer', () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    expect(TestBed.inject(AuthService).user()?.status).toBe('PENDING');
  });

  it('refreshMe() updates and saves the status from /api/auth/me', () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const auth = TestBed.inject(AuthService);

    auth.refreshMe().subscribe();
    TestBed.inject(HttpTestingController).expectOne(ME_URL).flush({
      email: 'new@empire-desk.test',
      role: 'MEMBER',
      status: 'ACTIVE', // approved!
      currentMembershipStatus: 'NONE',
      membershipEndDate: null,
    });

    expect(auth.user()?.status).toBe('ACTIVE');
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"status":"ACTIVE"'); // remembered
  });

  it('refreshMe() returns the membership from /api/auth/me', () => {
    loginAs('MEMBER', 'laura.bennett@empire-desk.test');
    const auth = TestBed.inject(AuthService);
    let membership: unknown;

    auth.refreshMe().subscribe((m) => (membership = m));
    TestBed.inject(HttpTestingController).expectOne(ME_URL).flush({
      email: 'laura.bennett@empire-desk.test',
      role: 'MEMBER',
      status: 'ACTIVE',
      currentMembershipStatus: 'EXPIRING',
      membershipEndDate: '2026-12-04',
    });

    expect(membership).toEqual({
      fullName: '',
      status: 'EXPIRING',
      startDate: undefined, // not in this answer
      endDate: '2026-12-04',
      frozenUntil: null,
    });
  });

  it('refreshMe() treats an unknown membership status as NONE', () => {
    loginAs('MEMBER', 'laura.bennett@empire-desk.test');
    let membership: unknown;

    TestBed.inject(AuthService)
      .refreshMe()
      .subscribe((m) => (membership = m));
    TestBed.inject(HttpTestingController).expectOne(ME_URL).flush({
      email: 'laura.bennett@empire-desk.test',
      role: 'MEMBER',
      status: 'ACTIVE',
      currentMembershipStatus: 'SOMETHING_NEW',
      membershipEndDate: '2026-12-04',
    });

    expect(membership).toEqual({
      fullName: '',
      status: 'NONE',
      startDate: null,
      endDate: null,
      frozenUntil: null,
    });
  });
});
