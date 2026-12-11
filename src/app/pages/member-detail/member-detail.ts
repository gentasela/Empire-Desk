import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LoadState } from '../../logic/load-state';
import { dateInGym, formatMonthYear } from '../../logic/membership';
import { formatPhone, initials, parseMemberId, whatsappLink } from '../../logic/members';
import { LanguageService } from '../../shared/language.service';
import { MembershipBadge } from '../../shared/membership-badge/membership-badge';
import { NewMember } from '../../shared/new-member/new-member';
import { VisitsPanel } from '../../shared/visits-panel/visits-panel';
import { Member, MembersService } from '../../shared/members.service';
import { MembershipSection } from './membership-section/membership-section';

// The normal states, plus one more for this page: the member doesn't exist (404)
type DetailState = LoadState<Member> | { status: 'notFound' };

// One member: photo (or initials), name, email, phone as a WhatsApp link
@Component({
  selector: 'app-member-detail-page',
  imports: [RouterLink, TranslatePipe, MembershipSection, MembershipBadge, VisitsPanel, NewMember], // used in the template
  templateUrl: './member-detail.html',
  styleUrl: './member-detail.scss',
  host: { class: 'page' }, // normal page width (see styles.scss)
})
export class MemberDetailPage {
  private readonly members = inject(MembersService);
  private readonly language = inject(LanguageService).language; // month names follow the app language

  // The ":id" from the address /members/:id.
  // The router fills this in for us (withComponentInputBinding in app.config.ts).
  readonly id = input.required<string>();

  protected readonly state = signal<DetailState>({ status: 'loading' });
  protected readonly photoFailed = signal(false); // the photo link is broken → show initials
  protected readonly editing = signal(false); // is the "Edit details" form open?
  protected readonly saved = signal(false); // show "Details saved." after an edit

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector); // for afterNextRender outside the constructor

  // Pure helpers, so the template can use them
  protected readonly initials = initials;
  protected readonly whatsappLink = whatsappLink;
  protected readonly formatPhone = formatPhone;

  // "December 2026" for "Member since ...", in the gym's time zone
  protected memberSince(createdAt: string): string {
    return formatMonthYear(dateInGym(new Date(createdAt)), this.language());
  }

  private request?: Subscription;

  constructor() {
    // Runs now and again whenever the id changes (e.g. going from member 5 to member 6)
    effect(() => this.load(this.id()));
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe()); // leaving: stop waiting
  }

  // After a membership was added: load the member again WITHOUT the loading
  // state, so the page doesn't flash. The badge and end date update.
  protected refresh(): void {
    const id = parseMemberId(this.id());
    if (id === null) return;
    this.request?.unsubscribe();
    this.request = this.members.getMember(id).subscribe({
      next: (member) => this.state.set({ status: 'ready', data: member }),
      error: () => {}, // keep showing the member as it was; the form already said "added"
    });
  }

  // "Edit details" button: open or close the form (the form puts the cursor in the name)
  protected toggleEdit(): void {
    this.saved.set(false);
    this.editing.update((open) => !open);
  }

  // Cancel (or Escape) in the form: close it, back to the button that opened it
  protected closeEdit(): void {
    this.editing.set(false);
    this.focusEditButton();
  }

  // Saved: show the new details right away (the backend sent the member back)
  protected edited(member: Member): void {
    this.state.set({ status: 'ready', data: member });
    this.editing.set(false);
    this.saved.set(true); // "Details saved." is read out (role="status")
    this.focusEditButton();
  }

  // The form is gone after closing: without this the focus would be lost (back to <body>)
  private focusEditButton(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#edit-details')?.focus(),
      { injector: this.injector },
    );
  }

  // "Try again" button
  protected retry(): void {
    this.load(this.id());
  }

  private load(idText: string): void {
    this.request?.unsubscribe(); // forget an older request
    this.photoFailed.set(false);
    this.editing.set(false); // another member (e.g. the "existing member" link): form closed
    this.saved.set(false);

    // Not a real id (e.g. /members/abc): it can't exist, no need to ask the backend
    const id = parseMemberId(idText);
    if (id === null) {
      this.state.set({ status: 'notFound' });
      return;
    }

    this.state.set({ status: 'loading' });
    this.request = this.members.getMember(id).subscribe({
      next: (member) => this.state.set({ status: 'ready', data: member }),
      error: (error: unknown) => {
        // 404 = no such member (or deleted); anything else = something went wrong
        const notFound = error instanceof HttpErrorResponse && error.status === 404;
        this.state.set({ status: notFound ? 'notFound' : 'error' });
      },
    });
  }
}
