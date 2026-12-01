import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LoadState } from '../../logic/load-state';
import { endDateKey, formatDate } from '../../logic/membership';
import { AuthService, MyMembership } from '../../shared/auth.service';
import { LanguageService } from '../../shared/language.service';
import { MembershipBadge } from '../../shared/membership-badge/membership-badge';

// The member's own page.
// - Waiting for approval: a "waiting" message.
// - Approved: their current membership (badge + end date, or "ask at the desk"),
//   then "your QR card will appear here soon" (the QR card comes in a later step).
@Component({
  selector: 'app-me-page',
  imports: [TranslatePipe, MembershipBadge], // used in the template
  host: { class: 'page' }, // normal page width (see styles.scss)
  templateUrl: './me.html',
  styleUrl: './me.scss',
})
export class MyCardPage {
  private readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService).language; // dates follow the app language

  // Waiting for approval? Updates by itself when the status changes.
  protected readonly pending = computed(() => this.auth.user()?.status === 'PENDING');

  // The membership from /api/auth/me: loading, error or ready
  protected readonly membership = signal<LoadState<MyMembership>>({ status: 'loading' });

  // Pure helpers, so the template can use them
  protected readonly endDateKey = endDateKey;
  protected readonly formatDate = formatDate;

  private request?: Subscription;

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe()); // leaving: stop waiting
  }

  // Ask the backend: the account status (approved yet?) and the membership.
  // Also used by the "Try again" button.
  protected load(): void {
    this.request?.unsubscribe();
    this.membership.set({ status: 'loading' });
    this.request = this.auth.refreshMe().subscribe({
      next: (membership) => this.membership.set({ status: 'ready', data: membership }),
      // The saved account status is still shown; only the membership part shows the error.
      // (A 401 is handled by the interceptor: it logs out.)
      error: () => this.membership.set({ status: 'error' }),
    });
  }
}
