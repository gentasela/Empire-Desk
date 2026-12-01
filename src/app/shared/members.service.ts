import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoadState } from '../logic/load-state';

// One member, as GET /api/members sends it (only the fields we use)
export interface Member {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string | null; // e.g. "+38970123456", or null
  photoUrl: string | null;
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

  // Load the same search and page again (when opening the page, or "Try again")
  reloadList(): void {
    this.loadList(this.currentQuery(), this.currentPage());
  }
}
