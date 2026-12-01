import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../shared/auth.service';
import { MembershipBadge } from '../../shared/membership-badge/membership-badge';
import { MembersService } from '../../shared/members.service';
import { PendingApprovals } from './pending-approvals/pending-approvals';

// How long to wait after the last key press before searching
const SEARCH_DELAY_MS = 300;

// Member list for OWNER and DESK: search, pages, and a link to each member
@Component({
  selector: 'app-members-page',
  imports: [RouterLink, TranslatePipe, PendingApprovals, MembershipBadge], // used in the template
  templateUrl: './members.html',
  styleUrl: './members.scss',
  host: { class: 'page' }, // normal page width (see styles.scss)
})
export class MembersPage {
  protected readonly members = inject(MembersService);
  private readonly auth = inject(AuthService);

  // Only the OWNER approves sign-ups (the backend also refuses everyone else)
  protected readonly isOwner = computed(() => this.auth.user()?.role === 'OWNER');

  // What is in the search box (starts with the last search, if we come back)
  protected readonly searchText = signal(this.members.query());

  // Is the list loading right now? (disables the page buttons)
  protected readonly loading = computed(() => this.members.list().status === 'loading');

  // Five empty rows for the loading skeleton
  protected readonly skeletonRows = [1, 2, 3, 4, 5];

  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.members.reloadList(); // fresh data every time the page opens
    // Leaving the page: don't search anymore
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  // Called on every key press in the search box.
  // We wait until the user stops typing for 300 ms, so typing "Arta"
  // makes ONE request instead of four.
  protected onSearch(text: string): void {
    this.searchText.set(text);
    clearTimeout(this.searchTimer); // forget the timer from the previous key press
    this.searchTimer = setTimeout(() => {
      const query = text.trim();
      if (query !== this.members.query()) this.members.loadList(query, 0); // new search: first page
    }, SEARCH_DELAY_MS);
  }

  // Previous / next page
  protected goToPage(page: number): void {
    this.members.loadList(this.members.query(), page);
  }
}
