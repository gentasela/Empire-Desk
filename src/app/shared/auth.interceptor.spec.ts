import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { LOGIN_URL, loginAs } from '../../testing/auth';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const ME_URL = `${environment.apiUrl}/api/auth/me`;

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController; // the fake server

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), // same as the app
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => localStorage.clear());

  it('adds the token to API calls when logged in', () => {
    loginAs('OWNER');
    http.get(ME_URL).subscribe();

    const request = backend.expectOne(ME_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
  });

  it('sends no token when logged out', () => {
    http.get(ME_URL).subscribe();
    expect(backend.expectOne(ME_URL).request.headers.has('Authorization')).toBe(false);
  });

  it('never sends the token to other addresses', () => {
    loginAs('OWNER');
    http.get('/i18n/en.json').subscribe(); // translation file
    expect(backend.expectOne('/i18n/en.json').request.headers.has('Authorization')).toBe(false);
  });

  it('logs out and goes to /login when the API answers 401', () => {
    loginAs('OWNER');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    http.get(ME_URL).subscribe({ error: () => {} });

    backend.expectOne(ME_URL).flush(null, { status: 401, statusText: 'Unauthorized' }); // empty body

    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('does not log out on a 401 from a wrong password (no token sent)', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    let status = 0;
    TestBed.inject(AuthService)
      .login('elira.shala@empire-desk.test', 'wrong')
      .subscribe({ error: (e) => (status = e.status) });

    backend.expectOne(LOGIN_URL).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401); // the login page still gets the error
    expect(navigate).not.toHaveBeenCalled();
  });
});
