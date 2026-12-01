// Test helpers (not part of the app) for logging in without a real backend.
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../environments/environment';
import { AccountStatus, Role } from '../app/logic/auth';
import { AuthService } from '../app/shared/auth.service';

// The address of the login call, as the app builds it
export const LOGIN_URL = `${environment.apiUrl}/api/auth/login`;

// A date one hour from now, as the backend would send it
export function inOneHour(): string {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString();
}

// Log in as a role: calls the real AuthService.login() and answers the
// HTTP call with a fake token. Needs provideHttpClientTesting() in the test.
export function loginAs(
  role: Role,
  email = 'test@empire-desk.test',
  status: AccountStatus = 'ACTIVE',
): void {
  TestBed.inject(AuthService).login(email, 'test-password').subscribe();
  TestBed.inject(HttpTestingController)
    .expectOne(LOGIN_URL)
    .flush({ token: 'test-token', expiresAt: inOneHour(), role, status });
}
