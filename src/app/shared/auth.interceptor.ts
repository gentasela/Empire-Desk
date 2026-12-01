import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

// Runs for EVERY request made with HttpClient (registered in app.config.ts).
// 1. Adds "Authorization: Bearer <token>" to calls to OUR API.
// 2. If the API answers 401 (token not accepted anymore), logs out → /login.
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const token = auth.token();

  // Only our API gets the token, never other addresses (like the translation files).
  // The "/" stops a look-alike address such as "http://localhost:8080.evil.com".
  const isApiCall = request.url.startsWith(`${environment.apiUrl}/`);
  const sendsToken = isApiCall && token !== null;

  // Requests can't be changed, so we send a copy with the extra header
  const outgoing = sendsToken
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      // Check the status code, not the message: some 401s have an empty body.
      // Only when we sent a token: a 401 from a wrong password on the
      // login form must NOT log out, the login page shows a message instead.
      if (sendsToken && error instanceof HttpErrorResponse && error.status === 401) {
        auth.logout();
      }
      return throwError(() => error); // the caller still gets the error
    }),
  );
};
