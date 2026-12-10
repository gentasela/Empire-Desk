import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { map, Observable, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AccountStatus,
  isAccountStatus,
  isRole,
  readSavedSession,
  Role,
  Session,
} from '../logic/auth';
import { isMembershipStatus, MembershipStatus } from '../logic/membership';
import { saveWatch } from './quiet-watch-storage';

// Where the session is saved in the browser
const STORAGE_KEY = 'empire-desk.session';

// What POST /api/auth/login answers
interface LoginResponse {
  token: string;
  expiresAt: string; // ISO date, e.g. "2026-12-01T22:00:00Z"
  role: string; // checked with isRole() before we trust it
  status: string; // checked with isAccountStatus()
}

// What GET /api/auth/me answers (the status comes fresh from the database)
interface MeResponse {
  email: string;
  role: string;
  status: string;
  fullName: string | null; // MEMBER only: the name on the QR card
  currentMembershipStatus: string | null; // MEMBER only; calculated by the backend
  membershipStartDate: string | null; // start of the latest membership ("starts on ...")
  membershipEndDate: string | null;
  frozenUntil: string | null; // last day of the running freeze
}

// The logged-in member's current membership (from /api/auth/me).
// Not saved in localStorage: it changes with the date, so we always ask fresh.
export interface MyMembership {
  fullName: string; // for the QR card
  status: MembershipStatus;
  startDate: string | null; // for "Your membership starts on ..."; null when NONE
  endDate: string | null; // null when NONE
  frozenUntil: string | null; // "paused until ..."; null unless FROZEN
}

// What the sign-up form sends to POST /api/auth/register.
// There is no "role": the backend always makes a MEMBER.
export interface SignupData {
  fullName: string;
  email: string;
  phoneNumber: string | null; // optional; null when left empty
  password: string;
}

// The logged-in user, as components see it (no token: they don't need it)
export interface CurrentUser {
  email: string;
  role: Role;
  status: AccountStatus; // PENDING until the owner approves the account
}

// Read the saved session. localStorage can throw (e.g. private mode), so try/catch.
function loadSession(): Session | null {
  try {
    return readSavedSession(localStorage.getItem(STORAGE_KEY), Date.now());
  } catch {
    return null; // can't read: behave as if logged out
  }
}

// Save (or, with null, delete) the session. If it fails the app still works,
// you just have to log in again after a page reload.
function storeSession(session: Session | null): void {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore: staying logged in after a reload is nice to have, not required
  }
}

// Knows who is logged in, logs in and out
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  // The whole session (with the token). Starts with the saved one, if still valid.
  private readonly session = signal<Session | null>(loadSession());

  // Timer that logs out when the token expires (while the app stays open)
  private expiryTimer?: ReturnType<typeof setTimeout>;

  // Read-only signals for components
  readonly user = computed<CurrentUser | null>(() => {
    const session = this.session();
    return session ? { email: session.email, role: session.role, status: session.status } : null;
  });
  readonly isLoggedIn = computed(() => this.session() !== null);

  constructor() {
    this.startExpiryTimer(); // a restored session also needs its timer
  }

  // The token for the interceptor, or null when logged out
  token(): string | null {
    return this.session()?.token ?? null;
  }

  // Send email + password to the backend. On success: save the session and
  // return the role (the login page uses it to pick the start page).
  // On failure the HTTP error goes to the caller, who shows the message.
  login(email: string, password: string): Observable<Role> {
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/api/auth/login`, { email, password })
      .pipe(
        map((response) => {
          // Never trust data blindly, not even from our own backend
          if (!isRole(response.role)) throw new Error(`Unknown role: ${response.role}`);
          if (!isAccountStatus(response.status))
            throw new Error(`Unknown status: ${response.status}`);

          const session: Session = {
            token: response.token,
            expiresAt: response.expiresAt,
            email, // the backend's answer has no email; it's the one we just used
            role: response.role,
            status: response.status,
          };
          this.session.set(session); // header, guards etc. update
          storeSession(session); // remember it after a reload
          this.startExpiryTimer();
          return session.role;
        }),
      );
  }

  // Ask the backend about the logged-in user (GET /api/auth/me). Used by /me:
  // 1. saves the CURRENT account status (the owner may have approved the account
  //    since we logged in), so the "waiting" message disappears without a new login
  // 2. returns the current membership (NONE when the backend sends none)
  refreshMe(): Observable<MyMembership> {
    return this.http.get<MeResponse>(`${environment.apiUrl}/api/auth/me`).pipe(
      map((response) => {
        const session = this.session();
        if (session && isAccountStatus(response.status)) {
          const updated = { ...session, status: response.status }; // copy with the new status
          this.session.set(updated);
          storeSession(updated);
        }
        // Never trust data blindly: anything unknown counts as "no membership"
        const status = isMembershipStatus(response.currentMembershipStatus)
          ? response.currentMembershipStatus
          : 'NONE';
        return {
          fullName: response.fullName ?? '',
          status,
          startDate: status === 'NONE' ? null : response.membershipStartDate,
          endDate: status === 'NONE' ? null : response.membershipEndDate,
          frozenUntil: status === 'FROZEN' ? response.frozenUntil : null,
        };
      }),
    );
  }

  // Create a new MEMBER account (it starts as "waiting for approval"),
  // then log in with the same email and password, so the user is in right away.
  // Returns the role like login() does. Errors (e.g. 409 = email taken) go to the caller.
  register(data: SignupData): Observable<Role> {
    return this.http
      .post(`${environment.apiUrl}/api/auth/register`, data)
      .pipe(switchMap(() => this.login(data.email, data.password))); // after success: log in
  }

  // Forget the session (and the person's "Tell me when it's quiet") and go to the login page
  logout(): void {
    clearTimeout(this.expiryTimer);
    this.session.set(null);
    storeSession(null);
    saveWatch(null); // the next person on this browser must not get the watch
    this.router.navigateByUrl('/login');
  }

  // Log out automatically at the moment the token expires
  private startExpiryTimer(): void {
    clearTimeout(this.expiryTimer); // never two timers at once
    const session = this.session();
    if (!session) return;

    const msLeft = Date.parse(session.expiresAt) - Date.now();
    this.expiryTimer = setTimeout(() => this.logout(), msLeft); // tokens live 12 hours
  }
}
