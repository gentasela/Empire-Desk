import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import {
  addMembershipErrorKey,
  amountErrorKey,
  MEMBERSHIP_PLANS,
  MembershipPlan,
  parseAmount,
  todayInGym,
} from '../../../logic/membership';
import { DateInWordsPipe } from '../../../shared/date-in-words.pipe';
import { InfoService } from '../../../shared/info.service';
import { LanguageService } from '../../../shared/language.service';
import { MembershipsService } from '../../../shared/memberships.service';
import { fillAmountFromPrices } from '../../../shared/price-fill';

// Angular validator around the pure rule: { amount: 'membership.add.errors...' } or null
function amountValidator(control: AbstractControl<string>): ValidationErrors | null {
  const key = amountErrorKey(control.value);
  return key ? { amount: key } : null;
}

// OWNER only (the member page decides): add a membership after the member paid.
// Tells the page with (saved) so it can show the new status and history.
@Component({
  selector: 'app-add-membership',
  imports: [ReactiveFormsModule, TranslatePipe, DateInWordsPipe], // used in the template
  templateUrl: './add-membership.html',
  styleUrl: './add-membership.scss',
})
export class AddMembership {
  readonly memberId = input.required<number>(); // which member gets the membership
  readonly saved = output<void>(); // "a membership was added": the page reloads

  private readonly memberships = inject(MembershipsService);
  private readonly injector = inject(Injector); // for afterNextRender outside the constructor
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly info = inject(InfoService);
  protected readonly language = inject(LanguageService).language; // for the date in words

  protected readonly plans = MEMBERSHIP_PLANS; // the options of the select, shortest first

  // plan and startDate always have a value; the amount starts empty (null)
  protected readonly form = this.fb.group({
    plan: this.fb.control<MembershipPlan>('MONTH_1'),
    startDate: this.fb.control(todayInGym(new Date()), Validators.required), // default: today
    // A text field (no up/down arrows, the same in every browser); parseAmount reads it
    amountPaid: this.fb.control('', amountValidator),
  });

  protected readonly submitted = signal(false); // tried to save at least once?
  protected readonly saving = signal(false); // waiting for the backend?
  protected readonly errorKey = signal<string | null>(null); // why saving failed
  protected readonly done = signal(false); // "Membership added." message

  // Do we know the prices? Then the hint says the amount comes from the price list
  protected readonly hasPrices = computed(() => Object.keys(this.info.prices()).length > 0);

  // "Amount paid" = the chosen plan's price (the owner can still change it, e.g. a discount).
  // Kept to fill the amount in again after the form is reset.
  private readonly fillPrice = fillAmountFromPrices(
    this.form.controls.plan,
    this.form.controls.amountPaid,
  );

  // Error text (translation key) for a field, shown only after the first try
  protected fieldError(field: 'startDate' | 'amountPaid'): string | null {
    if (!this.submitted()) return null;
    const errors = this.form.controls[field].errors;
    if (!errors) return null;
    return field === 'startDate' ? 'membership.add.errors.startDateRequired' : errors['amount'];
  }

  protected save(): void {
    if (this.saving()) return; // already saving (e.g. Enter pressed twice)
    this.submitted.set(true);
    this.errorKey.set(null);
    this.done.set(false);

    if (this.form.invalid) {
      // After the errors are drawn, focus the first wrong field
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }

    this.saving.set(true); // button shows "Saving…" and is disabled
    const { plan, startDate, amountPaid } = this.form.getRawValue();

    this.memberships
      .create(this.memberId(), { plan, startDate, amountPaid: parseAmount(amountPaid)! }) // checked above
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.done.set(true); // read out by screen readers (role="status")
          // Ready for the next one: same defaults, no error messages
          this.submitted.set(false);
          this.form.reset({ plan: 'MONTH_1', startDate: todayInGym(new Date()), amountPaid: '' });
          this.fillPrice(); // the 1-month price again
          this.saved.emit(); // the page reloads the status, end date and history
        },
        error: (error: unknown) => {
          const status = error instanceof HttpErrorResponse ? error.status : -1; // -1 = not HTTP
          this.errorKey.set(addMembershipErrorKey(status));
          this.saving.set(false); // let the owner try again
        },
      });
  }
}
