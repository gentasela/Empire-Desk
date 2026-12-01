import { afterNextRender, Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MembersService, PendingAccount } from '../../../shared/members.service';

type Action = 'approve' | 'reject';

// The message (translation key) for each action, after success and after failure
const DONE_KEY: Record<Action, string> = {
  approve: 'approvals.approved',
  reject: 'approvals.rejected',
};
const FAILED_KEY: Record<Action, string> = {
  approve: 'approvals.approveFailed',
  reject: 'approvals.rejectFailed',
};

// A message about one person, e.g. { key: 'approvals.approved', name: 'Arta' }
interface Message {
  key: string;
  name: string;
}

// OWNER only (the members page decides that): sign-ups waiting for approval,
// with Approve and Reject. Reject asks "are you sure?" first.
@Component({
  selector: 'app-pending-approvals',
  imports: [TranslatePipe], // translate in the template
  templateUrl: './pending-approvals.html',
  styleUrl: './pending-approvals.scss',
})
export class PendingApprovals {
  protected readonly members = inject(MembersService);
  private readonly injector = inject(Injector); // for afterNextRender outside the constructor
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly confirmingId = signal<number | null>(null); // whose "Reject?" question is open
  protected readonly working = signal<{ id: number; action: Action } | null>(null); // request running
  protected readonly done = signal<Message | null>(null); // "Arta was approved."
  protected readonly failed = signal<Message | null>(null); // "Couldn't approve Arta."

  constructor() {
    this.members.loadPending();
  }

  // The name to show: the one from the sign-up form, or the email if there's none
  protected nameOf(account: PendingAccount): string {
    return account.fullName ?? account.email;
  }

  // Is this button's request running? (shows the spinner)
  protected isWorking(account: PendingAccount, action: Action): boolean {
    const working = this.working();
    return working !== null && working.id === account.id && working.action === action;
  }

  protected approve(account: PendingAccount): void {
    this.run(account, 'approve');
  }

  // First click on "Reject": only ask. Focus moves to "Yes, reject".
  protected askReject(account: PendingAccount): void {
    this.confirmingId.set(account.id);
    this.focusAfterRender(`#confirm-reject-${account.id}`);
  }

  // "Cancel": close the question, focus goes back to that person's "Reject" button
  protected cancelReject(account: PendingAccount): void {
    this.confirmingId.set(null);
    this.focusAfterRender(`#reject-${account.id}`);
  }

  protected confirmReject(account: PendingAccount): void {
    this.run(account, 'reject');
  }

  private run(account: PendingAccount, action: Action): void {
    if (this.working()) return; // one at a time
    this.working.set({ id: account.id, action }); // button shows the spinner
    this.done.set(null);
    this.failed.set(null);
    const name = this.nameOf(account);

    this.members.decide(account.id, action).subscribe({
      next: () => {
        this.working.set(null);
        this.confirmingId.set(null);
        // e.g. "Arta was approved." (read out: role="status")
        this.done.set({ key: DONE_KEY[action], name });
        // The row (and the button that had focus) is gone: move focus to the heading
        this.focusAfterRender('#approvals-title');
      },
      error: () => {
        this.working.set(null);
        this.failed.set({ key: FAILED_KEY[action], name }); // read out: role="alert"
      },
    });
  }

  // Focus an element, but only after Angular has drawn the change (it may not exist yet)
  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
