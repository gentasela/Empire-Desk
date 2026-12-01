import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LoadState } from '../../../logic/load-state';
import {
  daysLeftText,
  endDateKey,
  formatDate,
  formatMkd,
  Membership,
  membershipEndingOn,
  showsDaysLeft,
} from '../../../logic/membership';
import { AuthService } from '../../../shared/auth.service';
import { LanguageService } from '../../../shared/language.service';
import { Member } from '../../../shared/members.service';
import { MembershipBadge } from '../../../shared/membership-badge/membership-badge';
import { MembershipsService } from '../../../shared/memberships.service';
import { AddMembership } from '../add-membership/add-membership';

// "Membership" part of the member page.
// Everyone who can open the page (OWNER, DESK) sees the current status and end date
// (they come with the member). Only the OWNER sees the history: that API is OWNER only.
@Component({
  selector: 'app-membership-section',
  imports: [TranslatePipe, MembershipBadge, AddMembership], // used in the template
  templateUrl: './membership-section.html',
  styleUrl: './membership-section.scss',
})
export class MembershipSection {
  readonly member = input.required<Member>(); // given by the member page
  readonly changed = output<void>(); // a membership was added: the page reloads the member

  private readonly memberships = inject(MembershipsService);
  private readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService).language; // dates follow the app language

  protected readonly isOwner = computed(() => this.auth.user()?.role === 'OWNER');

  // The history list: loading, error or ready (only loaded for the OWNER)
  protected readonly history = signal<LoadState<Membership[]>>({ status: 'loading' });

  // "Ends 28 February 2027" / "Ended ..." (null when the member has no membership)
  protected readonly endKey = computed(() => endDateKey(this.member().currentMembershipStatus));

  // "12 days left": the days the BACKEND counted, taken from the history item
  // that ends on the member's end date. null when there's nothing to show.
  protected readonly daysLeft = computed(() => {
    const history = this.history();
    if (history.status !== 'ready' || !showsDaysLeft(this.member().currentMembershipStatus)) {
      return null;
    }
    const current = membershipEndingOn(history.data, this.member().membershipEndDate);
    return current ? daysLeftText(current.daysLeft) : null;
  });

  // Pure helpers, so the template can use them
  protected readonly formatDate = formatDate;
  protected readonly formatMkd = formatMkd;

  private request?: Subscription;

  constructor() {
    // Load the history for the OWNER, again whenever the member changes
    effect(() => {
      if (this.isOwner()) this.loadHistory(this.member().id);
    });
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe()); // leaving: stop waiting
  }

  // Also used by the "Try again" button
  protected loadHistory(memberId = this.member().id): void {
    this.request?.unsubscribe(); // forget an older request
    this.history.set({ status: 'loading' });
    this.request = this.memberships.forMember(memberId).subscribe({
      next: (list) => this.history.set({ status: 'ready', data: list }),
      error: () => this.history.set({ status: 'error' }),
    });
  }
}
