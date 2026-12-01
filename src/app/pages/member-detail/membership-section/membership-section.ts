import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LoadState } from '../../../logic/load-state';
import {
  canFreeze,
  dayCountText,
  daysLeftText,
  endDateKey,
  formatDate,
  formatMkd,
  freezeActionKey,
  Membership,
  membershipEndingOn,
  MembershipFreeze,
  showsDaysLeft,
  wasDate,
} from '../../../logic/membership';
import { AuthService } from '../../../shared/auth.service';
import { LanguageService } from '../../../shared/language.service';
import { Member } from '../../../shared/members.service';
import { MembershipBadge } from '../../../shared/membership-badge/membership-badge';
import { MembershipsService } from '../../../shared/memberships.service';
import { AddMembership } from '../add-membership/add-membership';
import { FreezeForm } from '../freeze-form/freeze-form';

// "Membership" part of the member page.
// Everyone who can open the page (OWNER, DESK) sees the current status and end date
// (they come with the member). Only the OWNER sees the history: that API is OWNER only.
@Component({
  selector: 'app-membership-section',
  imports: [TranslatePipe, MembershipBadge, AddMembership, FreezeForm], // used in the template
  templateUrl: './membership-section.html',
  styleUrl: './membership-section.scss',
})
export class MembershipSection {
  readonly member = input.required<Member>(); // given by the member page
  readonly changed = output<void>(); // added / frozen / freeze ended: the page reloads the member

  private readonly memberships = inject(MembershipsService);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector); // for afterNextRender outside the constructor
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly language = inject(LanguageService).language; // dates follow the app language

  protected readonly isOwner = computed(() => this.auth.user()?.role === 'OWNER');

  // The history list: loading, error or ready (only loaded for the OWNER)
  protected readonly history = signal<LoadState<Membership[]>>({ status: 'loading' });

  // "Ends 28 February 2027" / "Ended ..." (null when the member has no membership)
  protected readonly endKey = computed(() => endDateKey(this.member().currentMembershipStatus));

  // The history item the member's end date belongs to (OWNER only: needs the history)
  protected readonly currentItem = computed(() => {
    const history = this.history();
    return history.status === 'ready'
      ? membershipEndingOn(history.data, this.member().membershipEndDate)
      : null;
  });

  // "12 days left": the days the BACKEND counted. null when there's nothing to show.
  protected readonly daysLeft = computed(() => {
    const current = this.currentItem();
    return current && showsDaysLeft(this.member().currentMembershipStatus)
      ? daysLeftText(current.daysLeft)
      : null;
  });

  // "(was 28 February)" when freezes moved the end date; null otherwise
  protected readonly was = computed(() => {
    const current = this.currentItem();
    if (!current || current.originalEndDate === current.endDate) return null;
    return wasDate(current.originalEndDate, current.endDate, this.language());
  });

  // Show the "Freeze" button? OWNER, and the current membership is running
  protected readonly canFreezeNow = computed(() => {
    const current = this.currentItem();
    return this.isOwner() && current !== null && canFreeze(current.status);
  });

  protected readonly freezeOpen = signal(false); // is the freeze form open?
  protected readonly confirmingFreezeId = signal<number | null>(null); // whose "Are you sure?" is open
  protected readonly endingId = signal<number | null>(null); // freeze whose "End" is working
  protected readonly done = signal<string | null>(null); // "Membership frozen." (translation key)
  protected readonly failed = signal<string | null>(null); // "Couldn't end the freeze."

  // Pure helpers for the freezes in the history
  protected readonly freezeActionKey = freezeActionKey;
  protected readonly dayCountText = dayCountText;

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

  // ---- Freezing ----

  protected openFreeze(): void {
    this.done.set(null);
    this.failed.set(null);
    this.freezeOpen.set(true); // the form focuses its first field itself
  }

  // "Cancel" in the form: close it, focus goes back to the "Freeze" button
  protected closeFreeze(): void {
    this.freezeOpen.set(false);
    this.focusAfterRender('#freeze-button');
  }

  // Frozen: close the form, say so, and let the page reload the member
  protected onFrozen(): void {
    this.freezeOpen.set(false);
    this.done.set('membership.freeze.saved');
    this.changed.emit();
    this.focusAfterRender('#membership-title'); // the "Freeze" button is gone (now FROZEN)
  }

  // The question and "yes" button text for ending (running) or cancelling (not started) a freeze
  protected freezeConfirmKeys(freeze: MembershipFreeze): { question: string; yes: string } {
    return freeze.status === 'UPCOMING'
      ? { question: 'membership.freezes.confirmCancel', yes: 'membership.freezes.yesCancel' }
      : { question: 'membership.freezes.confirmEnd', yes: 'membership.freezes.yesEnd' };
  }

  // First click on "End freeze" / "Cancel freeze": only ask. Focus moves to "Yes, ...".
  protected askEndFreeze(freeze: MembershipFreeze): void {
    this.done.set(null);
    this.failed.set(null);
    this.confirmingFreezeId.set(freeze.id);
    this.focusAfterRender(`#freeze-confirm-${freeze.id}`);
  }

  // "Keep it": close the question, focus goes back to the "End freeze" button
  protected keepFreeze(freeze: MembershipFreeze): void {
    this.confirmingFreezeId.set(null);
    this.focusAfterRender(`#freeze-action-${freeze.id}`);
  }

  // "Yes, end it" / "Yes, cancel it": really end (running) or cancel (not started yet)
  protected endFreeze(membershipId: number, freeze: MembershipFreeze): void {
    if (this.endingId() !== null) return; // one at a time
    this.endingId.set(freeze.id);
    this.done.set(null);
    this.failed.set(null);
    const doneKey =
      freeze.status === 'UPCOMING' ? 'membership.freezes.cancelled' : 'membership.freezes.ended';

    this.memberships.endFreeze(membershipId, freeze.id).subscribe({
      next: () => {
        this.endingId.set(null);
        this.confirmingFreezeId.set(null);
        this.done.set(doneKey); // read out (role="status")
        this.changed.emit(); // new end date and status
        this.focusAfterRender('#membership-title'); // the button is gone
      },
      error: () => {
        this.endingId.set(null);
        this.failed.set('membership.freezes.endFailed'); // read out (role="alert")
      },
    });
  }

  // Focus an element after Angular has drawn the change (it may not exist yet)
  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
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
