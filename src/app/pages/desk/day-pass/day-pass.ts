import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { forkJoin, map, merge, Subscription } from 'rxjs';
import {
  canBuyDayPass,
  DayPassAnswer,
  DayPassForm,
  DayPassFailure,
  dayPassFailure,
  DayPassField,
  dayPassErrors,
  dayPassRequest,
  DayPassWho,
  guestNameSearches,
  membersNamed,
} from '../../../logic/day-pass';
import { LoadState } from '../../../logic/load-state';
import { CheckInsService } from '../../../shared/checkins.service';
import { InfoService } from '../../../shared/info.service';
import { MembershipBadge } from '../../../shared/membership-badge/membership-badge';
import { Member, MembersService } from '../../../shared/members.service';
import { fillAmountFromPrices } from '../../../shared/price-fill';

// Wait this long after the last key press before searching (one request, not one per letter)
const SEARCH_DELAY_MS = 300;

// How many members each "is this guest a member?" search may bring back
const NAME_CHECK_SIZE = 50;

// "Day pass": one paid visit for a guest (name optional) or a member without a running
// membership. Selling it checks the person in too; the desk page shows the green result.
// A guest's name is checked against the members first: a member must not pay for a visit
// they already paid for (names aren't unique, so the desk can still sell to the guest).
// The rules are in logic/day-pass.ts.
@Component({
  selector: 'app-day-pass',
  imports: [ReactiveFormsModule, TranslatePipe, MembershipBadge], // used in the template
  templateUrl: './day-pass.html',
  styleUrl: './day-pass.scss',
})
export class DayPass {
  readonly sold = output<DayPassAnswer>(); // sold and checked in
  readonly cancelled = output<void>(); // "Cancel" or Escape
  readonly checkInInstead = output<Member>(); // the "guest" is a member with a running membership

  private readonly checkIns = inject(CheckInsService);
  private readonly members = inject(MembersService);
  private readonly info = inject(InfoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector); // for afterNextRender outside the constructor
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    who: this.fb.control<DayPassWho>('guest'), // most day passes are for visitors
    guestName: '',
    amountPaid: '', // a text field: no up/down arrows (see parseAmount)
  });

  // The member search (only for "A member")
  protected readonly query = signal('');
  protected readonly results = signal<LoadState<Member[]> | null>(null); // null = nothing typed
  protected readonly chosen = signal<Member | null>(null); // the member who buys the day pass

  // Members whose name fits the guest's name (null = not checked, or the name changed since)
  protected readonly nameMatches = signal<Member[] | null>(null);
  protected readonly checkingName = signal(false); // searching the members right now?

  protected readonly submitted = signal(false); // tried to sell at least once?
  protected readonly saving = signal(false); // waiting for the backend?
  // Why selling failed (see dayPassFailure: a guest never gets a "member" message)
  protected readonly failure = signal<DayPassFailure | null>(null);

  protected readonly canBuyDayPass = canBuyDayPass; // for the template
  // Do we know the day pass price? Then the hint says the amount comes from the price list
  protected readonly hasPrice = computed(() => this.info.prices().DAY_PASS !== undefined);

  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchRequest?: Subscription;
  private sellRequest?: Subscription;

  constructor() {
    // "Amount paid" = the day pass price (the desk can still change it)
    fillAmountFromPrices('DAY_PASS', this.form.controls.amountPaid);

    // The form just opened: focus the chosen "Who" option (arrow keys switch between them)
    this.focus('input[name="who"]:checked');

    // Another name (or "Member"): the old warning doesn't fit anymore
    merge(this.form.controls.guestName.valueChanges, this.form.controls.who.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.nameMatches.set(null));

    // Leaving: no late searches or answers
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.searchTimer);
      this.searchRequest?.unsubscribe();
      this.sellRequest?.unsubscribe();
    });
  }

  // Error text (translation key) for a part of the form, shown only after the first try
  protected fieldError(field: DayPassField): string | null {
    if (!this.submitted()) return null;
    return dayPassErrors(this.formValues())[field] ?? null;
  }

  // Every key press in the search box
  protected onInput(text: string): void {
    this.query.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search(), SEARCH_DELAY_MS);
  }

  // Search now (also "Try again" after an error)
  protected search(): void {
    this.searchRequest?.unsubscribe(); // an older, slower answer must not overwrite this one
    const text = this.query().trim();
    if (!text) {
      this.results.set(null); // empty box: show nothing
      return;
    }
    this.results.set({ status: 'loading' });
    this.searchRequest = this.members.searchByName(text).subscribe({
      next: (found) => this.results.set({ status: 'ready', data: found }),
      error: () => this.results.set({ status: 'error' }),
    });
  }

  // "Choose" next to a member: the search goes away, the chosen member is shown
  protected choose(member: Member): void {
    this.chosen.set(member);
    this.failure.set(null);
    this.focus('#dp-change'); // the list is gone: keep the focus near ("Change")
  }

  // "Change": back to the search, with the cursor in it
  protected change(): void {
    this.chosen.set(null);
    this.focus('#dp-search');
  }

  // "Sell and check in". guestAnyway = "Sell to a guest anyway" after the name warning.
  protected sell(guestAnyway = false): void {
    if (this.saving() || this.checkingName()) return; // already busy (e.g. Enter pressed twice)
    this.submitted.set(true);
    this.failure.set(null);
    this.nameMatches.set(null);

    const values = this.formValues();
    if (Object.keys(dayPassErrors(values)).length > 0) {
      this.focus('[aria-invalid="true"]'); // after the errors are drawn: the first wrong part
      return;
    }

    // A guest WITH a name: first check that it isn't a member's name
    if (values.who === 'guest' && values.guestName.trim() && !guestAnyway) {
      this.checkGuestName(values);
      return;
    }
    this.send(values);
  }

  // The warning's "Sell to the member": the day pass goes to the member (their visit, their calendar)
  protected sellToMember(member: Member): void {
    this.form.controls.who.setValue('member'); // (this also hides the warning)
    this.chosen.set(member);
    this.sell();
  }

  // Search the members for the guest's name (a few searches, see guestNameSearches), then
  // warn when a member fits, or sell. A failed search doesn't block selling (only a warning).
  private checkGuestName(values: DayPassForm): void {
    const searches = guestNameSearches(values.guestName);
    if (searches.length === 0) {
      this.send(values); // only single letters typed: nothing to compare
      return;
    }
    this.checkingName.set(true); // button shows "Checking the name…"
    this.sellRequest = forkJoin(
      searches.map((text) => this.members.searchByName(text, NAME_CHECK_SIZE)),
    )
      .pipe(map((lists) => membersNamed(values.guestName, lists.flat())))
      .subscribe({
        next: (matches) => {
          this.checkingName.set(false);
          if (matches.length === 0) {
            this.send(values); // nobody with this name: sell to the guest
            return;
          }
          this.nameMatches.set(matches); // the warning (read out: role="alert")
          this.focus('.name-warning button'); // the first choice in the warning
        },
        error: () => {
          this.checkingName.set(false);
          this.send(values); // can't check: don't block the sale
        },
      });
  }

  // Send the sale to the backend
  private send(values: DayPassForm): void {
    this.saving.set(true); // button shows "Selling…" and is disabled
    this.sellRequest = this.checkIns.sellDayPass(dayPassRequest(values)).subscribe({
      next: (answer) => {
        this.saving.set(false);
        this.sold.emit(answer); // the page shows the green result
      },
      error: (error: unknown) => {
        const http = error instanceof HttpErrorResponse ? error : null; // -1: not an HTTP error
        const forGuest = values.who === 'guest';
        this.failure.set(dayPassFailure(http?.status ?? -1, http?.error ?? null, forGuest));
        this.saving.set(false); // let them fix it and try again
      },
    });
  }

  // The form's values together with the chosen member (for the rules)
  private formValues(): DayPassForm {
    const { who, guestName, amountPaid } = this.form.getRawValue();
    return { who, guestName, amountPaid, memberId: this.chosen()?.id ?? null };
  }

  // Focus an element once the page has been drawn again
  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
