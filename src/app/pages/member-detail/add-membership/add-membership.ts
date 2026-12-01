import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import {
  addMembershipErrorKey,
  amountErrorKey,
  MembershipPlan,
  todayInGym,
} from '../../../logic/membership';
import { MembershipsService } from '../../../shared/memberships.service';

// The plans in the select, shortest first
const PLANS: readonly MembershipPlan[] = ['MONTH_1', 'MONTHS_3', 'MONTHS_12'];

// Angular validator around the pure rule: { amount: 'membership.add.errors...' } or null
function amountValidator(control: AbstractControl<number | null>): ValidationErrors | null {
  const key = amountErrorKey(control.value);
  return key ? { amount: key } : null;
}

// OWNER only (the member page decides): add a membership after the member paid.
// Tells the page with (saved) so it can show the new status and history.
@Component({
  selector: 'app-add-membership',
  imports: [ReactiveFormsModule, TranslatePipe], // used in the template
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

  protected readonly plans = PLANS;

  // plan and startDate always have a value; the amount starts empty (null)
  protected readonly form = this.fb.group({
    plan: this.fb.control<MembershipPlan>('MONTH_1'),
    startDate: this.fb.control(todayInGym(new Date()), Validators.required), // default: today
    amountPaid: new FormControl<number | null>(null, amountValidator),
  });

  protected readonly submitted = signal(false); // tried to save at least once?
  protected readonly saving = signal(false); // waiting for the backend?
  protected readonly errorKey = signal<string | null>(null); // why saving failed
  protected readonly done = signal(false); // "Membership added." message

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
      .create(this.memberId(), { plan, startDate, amountPaid: amountPaid! })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.done.set(true); // read out by screen readers (role="status")
          // Ready for the next one: same defaults, no error messages
          this.submitted.set(false);
          this.form.reset({ plan: 'MONTH_1', startDate: todayInGym(new Date()), amountPaid: null });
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
