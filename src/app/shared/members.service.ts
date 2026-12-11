import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable, Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoadState } from '../logic/load-state';
import { MembershipStatus } from '../logic/membership';
import { EditMemberRequest, NewMemberRequest } from '../logic/new-member';

// One member, as GET /api/members sends it (only the fields we use)
export interface Member {
  id: number;
  fullName: string;
  email: string | null; // null: a walk-in added at the desk without an email
  phoneNumber: string | null; // e.g. "+38970000012", or null
  photoUrl: string | null;
  createdAt: string | null; // when the member was added ("2026-12-01T10:00:00Z"); null for old members
  currentMembershipStatus: MembershipStatus; // calculated by the backend for today
  membershipEndDate: string | null; // e.g. "2027-02-28" (with frozen days); null when NONE
  frozenUntil: string | null; // last day of the running freeze; null unless FROZEN
  hasLogin: boolean; // the member has an account (logs in with the email, so it can't change)
}

// One page of the member list
export interface MemberPage {
  members: Member[];
  page: number; // 0 = first page (the backend counts from 0)
  totalPages: number;
  totalElements: number; // all matching members, on all pages
}

// What Spring sends for a paginated list (it has more fields; we only read these)
interface SpringPage<T> {
  content: T[];
  number: number;
  totalPages: number;
  totalElements: number;
}

// A sign-up waiting for the owner's approval (from GET /api/users?status=PENDING)
export interface PendingAccount {
  id: number; // the account id (used to approve / reject)
  email: string;
  fullName: string | null; // the member's name from the sign-up form
}

// Members per page
export const PAGE_SIZE = 20;

// Talks to the members API and keeps the list state in signals.
// providedIn 'root' = one shared instance, so the search and page are
// still there when you come back from a member's page.
@Injectable({ providedIn: 'root' })
export class MembersService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api/members`;

  // The list: loading, error, or ready with one page of members
  private readonly listState = signal<LoadState<MemberPage>>({ status: 'loading' });
  readonly list = this.listState.asReadonly();

  // What the list was (or is being) loaded for: search text and page
  private readonly currentQuery = signal('');
  private readonly currentPage = signal(0);
  readonly query = this.currentQuery.asReadonly();
  readonly page = this.currentPage.asReadonly();

  // Number of pages from the last answer; kept while the next page loads,
  // so the "previous / next" buttons don't jump around
  private readonly lastTotalPages = signal(0);
  readonly totalPages = this.lastTotalPages.asReadonly();

  // The request that is running now (so we can cancel it)
  private listRequest?: Subscription;

  // OWNER only: sign-ups waiting for approval
  private readonly users = `${environment.apiUrl}/api/users`;
  private readonly pendingState = signal<LoadState<PendingAccount[]>>({ status: 'loading' });
  readonly pending = this.pendingState.asReadonly();

  // Load one page; with a search text, only members whose name contains it
  loadList(query: string, page: number): void {
    // Cancel an older request: if it answered late, it would overwrite the newer result
    this.listRequest?.unsubscribe();

    this.currentQuery.set(query);
    this.currentPage.set(page);
    this.listState.set({ status: 'loading' });

    // The backend has two addresses: the full list, and search by name
    const url = query ? `${this.api}/search` : this.api;
    const params = {
      page, // which page (from 0)
      size: PAGE_SIZE,
      sort: 'fullName,asc', // A → Z
      ...(query ? { fullName: query } : {}), // add the search text only when searching
    };

    this.listRequest = this.http.get<SpringPage<Member>>(url, { params }).subscribe({
      next: (answer) => {
        this.lastTotalPages.set(answer.totalPages);
        this.listState.set({
          status: 'ready',
          data: {
            members: answer.content,
            page: answer.number,
            totalPages: answer.totalPages,
            totalElements: answer.totalElements,
          },
        });
      },
      error: () => this.listState.set({ status: 'error' }), // the page shows "Try again"
    });
  }

  // One member by id (for the detail page; it keeps its own state).
  // A missing member comes back as an error with status 404.
  getMember(id: number): Observable<Member> {
    return this.http.get<Member>(`${this.api}/${id}`);
  }

  // A few members whose name contains the text (for the desk's manual check-in), or more of
  // them (size) for the day pass's "is this guest a member?" check.
  // Doesn't touch the list above, so the members page keeps its own search.
  searchByName(query: string, size = 5): Observable<Member[]> {
    const params = { fullName: query, page: 0, size, sort: 'fullName,asc' };
    return this.http
      .get<SpringPage<Member>>(`${this.api}/search`, { params })
      .pipe(map((answer) => answer.content)); // only the members, not the page info
  }

  // OWNER or DESK: add a walk-in member (optionally with the first membership).
  // The answer is the new member. Errors (e.g. 409 "may already be a member") go to the caller.
  create(request: NewMemberRequest): Observable<Member> {
    return this.http.post<Member>(this.api, request);
  }

  // OWNER or DESK: change a member's name, phone and email. The answer is the saved member.
  // Errors (409 duplicate, 409 MEMBER_EMAIL_LOCKED) go to the caller.
  update(id: number, request: EditMemberRequest): Observable<Member> {
    return this.http.put<Member>(`${this.api}/${id}`, request);
  }

  // Load the sign-ups waiting for approval
  loadPending(): void {
    this.pendingState.set({ status: 'loading' });
    this.http.get<PendingAccount[]>(this.users, { params: { status: 'PENDING' } }).subscribe({
      next: (accounts) => this.pendingState.set({ status: 'ready', data: accounts }),
      error: () => this.pendingState.set({ status: 'error' }),
    });
  }

  // Approve or reject a sign-up. On success the person is removed from the
  // pending list. Errors go to the caller, which shows a message.
  decide(id: number, action: 'approve' | 'reject'): Observable<void> {
    return this.http.post(`${this.users}/${id}/${action}`, null).pipe(
      map(() => {
        const state = this.pendingState();
        if (state.status === 'ready') {
          // A new list without this person (filter makes a copy; signals need a new value)
          const others = state.data.filter((account) => account.id !== id);
          this.pendingState.set({ status: 'ready', data: others });
        }
      }),
    );
  }

  // Load the same search and page again (when opening the page, or "Try again")
  reloadList(): void {
    this.loadList(this.currentQuery(), this.currentPage());
  }
}
