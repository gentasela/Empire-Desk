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
import { CheckInsService } from '../../shared/checkins.service';
import { Member } from '../../shared/members.service';
import { MembershipBadge } from '../../shared/membership-badge/membership-badge';
import { ManualCheckIn } from './manual-checkin/manual-checkin';
import { Scanner } from './scanner/scanner';

// The front desk (DESK and OWNER): scan a member's QR, or check them in by name.
// The scanner only finds codes; this page decides (with the rules in logic/checkin.ts)
// when to send one, sends it, and shows the big result for a few seconds.
@Component({
  selector: 'app-desk-page',
  imports: [TranslatePipe, Scanner, ManualCheckIn, MembershipBadge], // used in the template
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
