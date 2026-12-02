import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LoadState } from '../../../logic/load-state';
import { MembershipBadge } from '../../../shared/membership-badge/membership-badge';
import { Member, MembersService } from '../../../shared/members.service';

// Wait this long after the last key press before searching (one request, not one per letter)
const SEARCH_DELAY_MS = 300;

// Check in without a QR (the member's phone is dead): find the member by name,
// press "Check in". The desk page sends the request and shows the same result.
@Component({
  selector: 'app-manual-checkin',
  imports: [TranslatePipe, MembershipBadge], // used in the template
  templateUrl: './manual-checkin.html',
  styleUrl: './manual-checkin.scss',
})
export class ManualCheckIn {
  readonly busy = input(false); // the desk is busy: "Check in" buttons are disabled
  readonly checkIn = output<Member>(); // "Check in" was pressed for this member

  private readonly members = inject(MembersService);

  // What is in the search box
  protected readonly query = signal('');
  // The results; null = nothing typed yet (no list, no "no match" message)
  protected readonly results = signal<LoadState<Member[]> | null>(null);

  private searchTimer?: ReturnType<typeof setTimeout>;
  private request?: Subscription;

  constructor() {
    // Leaving the page: no late searches
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.searchTimer);
      this.request?.unsubscribe();
    });
  }

  // Every key press in the search box
  protected onInput(text: string): void {
    this.query.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search(), SEARCH_DELAY_MS);
  }

  // "Try again" after an error
  protected search(): void {
    this.request?.unsubscribe(); // an older, slower answer must not overwrite this one
    const text = this.query().trim();
    if (!text) {
      this.results.set(null); // empty box: show nothing
      return;
    }
    this.results.set({ status: 'loading' });
    this.request = this.members.searchByName(text).subscribe({
      next: (found) => this.results.set({ status: 'ready', data: found }),
      error: () => this.results.set({ status: 'error' }),
    });
  }
}
