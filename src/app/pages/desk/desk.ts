import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription } from 'rxjs';
import {
  addRecent,
  CheckInAnswer,
  decideManual,
  decideScan,
  DeskResult,
  EMPTY_SCAN_MEMORY,
  finishScan,
  RecentEntry,
  refusalResult,
  RESULT_MS,
  successResult,
  timeInGym,
} from '../../logic/checkin';
import { DayPassAnswer, dayPassResult } from '../../logic/day-pass';
import { CheckInsService } from '../../shared/checkins.service';
import { Member } from '../../shared/members.service';
import { DayPass } from './day-pass/day-pass';
import { MembershipBadge } from '../../shared/membership-badge/membership-badge';
import { NewMember } from '../../shared/new-member/new-member';
import { ManualCheckIn } from './manual-checkin/manual-checkin';
import { Scanner } from './scanner/scanner';

// The front desk (DESK and OWNER): scan a member's QR, or check them in by name.
// The scanner only finds codes; this page decides (with the rules in logic/checkin.ts)
// when to send one, sends it, and shows the big result for a few seconds.
@Component({
  selector: 'app-desk-page',
  imports: [TranslatePipe, Scanner, ManualCheckIn, MembershipBadge, NewMember, DayPass], // used in the template
  templateUrl: './desk.html',
  styleUrl: './desk.scss',
  host: { class: 'page' }, // normal page width (see styles.scss)
})
export class DeskPage {
  private readonly checkIns = inject(CheckInsService);

  // What the desk remembers between camera frames (busy? last code?)
  private readonly memory = signal(EMPTY_SCAN_MEMORY);
  protected readonly busy = computed(() => this.memory().busy); // disables "Check in"

  protected readonly sending = signal(false); // a request is on its way: "Checking…"
  protected readonly result = signal<DeskResult | null>(null); // the big result, or none
  protected readonly recent = signal<RecentEntry[]>([]); // this session only, newest first

  protected readonly adding = signal(false); // is the "New member" form open?
  protected readonly added = signal<Member | null>(null); // just added: "Check in now"
  protected readonly sellingDayPass = signal(false); // is the "Day pass" form open?

  private request?: Subscription;
  private resultTimer?: ReturnType<typeof setTimeout>;
  private nextId = 1; // ids for the "Last check-ins" list

  constructor() {
    // Leaving the page: no late answers, no timer
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      clearTimeout(this.resultTimer);
    });
  }

  // The camera saw a code (many times a second): the rule decides if it is sent
  protected onScanned(code: string): void {
    const decision = decideScan(this.memory(), code, Date.now());
    this.memory.set(decision.memory);
    if (decision.send) this.send(this.checkIns.byQr(code));
  }

  // "Check in" by name was pressed
  protected onManual(member: Member): void {
    const decision = decideManual(this.memory());
    this.memory.set(decision.memory);
    if (decision.send) this.send(this.checkIns.byHand(member.id));
  }

  // "Day pass" / "New member" buttons: open or close that form. Only one form at a time,
  // so the desk never sees two forms below the row.
  protected toggleDayPass(): void {
    this.adding.set(false);
    this.sellingDayPass.update((open) => !open);
  }

  protected toggleNewMember(): void {
    this.sellingDayPass.set(false);
    this.adding.update((open) => !open);
  }

  // A walk-in was saved: close the form and offer "Check in now"
  protected onCreated(member: Member): void {
    this.adding.set(false);
    this.added.set(member);
  }

  // "Check in now" for the member just added: the same check-in as by name
  // (the backend still checks the membership, e.g. "no membership" if none was added)
  protected checkInAdded(member: Member): void {
    this.added.set(null);
    this.onManual(member);
  }

  // "Cancel" or Escape: close the form and give the focus back to the button
  protected closeForm(button: HTMLButtonElement): void {
    this.adding.set(false);
    button.focus();
  }

  // A day pass was sold (the visit is saved): close the form, show the green result like a
  // check-in (busy, so the camera waits until it goes away), focus back on the button
  protected onDayPassSold(answer: DayPassAnswer, button: HTMLButtonElement): void {
    this.sellingDayPass.set(false);
    this.memory.update((memory) => ({ ...memory, busy: true }));
    this.show(dayPassResult(answer));
    button.focus();
  }

  // The "guest" is a member with a running membership: close the form and check them in
  // (the same check-in as by name, with the same result)
  protected dayPassCheckIn(member: Member): void {
    this.sellingDayPass.set(false);
    this.onManual(member);
  }

  // "Cancel" or Escape in the day pass form
  protected closeDayPass(button: HTMLButtonElement): void {
    this.sellingDayPass.set(false);
    button.focus();
  }

  // "Scan next" button, or the result's time is up: hide it and scan again
  protected next(): void {
    clearTimeout(this.resultTimer);
    this.result.set(null);
    this.memory.set(finishScan(this.memory()));
  }

  // Send one check-in; success and refusal both end in a result
  private send(request: Observable<CheckInAnswer>): void {
    this.sending.set(true);
    this.request = request.subscribe({
      next: (answer) => this.show(successResult(answer)),
      error: (error: unknown) => {
        // A refusal is an HTTP error with a status and a body; anything else counts as "no answer"
        const http = error instanceof HttpErrorResponse ? error : null;
        this.show(refusalResult(http?.status ?? 0, http?.error ?? null));
      },
    });
  }

  // Show the result, add it to the list, and hide it again after RESULT_MS
  private show(result: DeskResult): void {
    this.sending.set(false);
    this.result.set(result);
    const entry = { id: this.nextId++, time: timeInGym(Date.now()), result };
    this.recent.set(addRecent(this.recent(), entry));
    this.resultTimer = setTimeout(() => this.next(), RESULT_MS);
  }
}
