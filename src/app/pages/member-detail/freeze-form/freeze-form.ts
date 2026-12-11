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
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import {
  errorCode,
  freezeDaysErrorKey,
  freezeErrorKey,
  parseAmount,
  todayInGym,
} from '../../../logic/membership';
import { MembershipsService } from '../../../shared/memberships.service';

// Angular validator around the pure rule: { days: 'membership.freeze.errors...' } or null
function daysValidator(control: AbstractControl<string>): ValidationErrors | null {
  const key = freezeDaysErrorKey(control.value);
  return key ? { days: key } : null;
}

// Small form to freeze the current membership (OWNER only; the section opens it).
// (saved) = frozen, the page reloads; (cancelled) = closed without saving.
@Component({
  selector: 'app-freeze-form',
  imports: [ReactiveFormsModule, TranslatePipe], // used in the template
  templateUrl: './freeze-form.html',
  styleUrl: './freeze-form.scss',
})
export class FreezeForm {
  readonly membershipId = input.required<number>(); // which membership to freeze
  readonly saved = output<void>();
  readonly cancelled = output<void>();

  private readonly memberships = inject(MembershipsService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    startDate: this.fb.control(todayInGym(new Date()), Validators.required), // default: today
    days: this.fb.control('', daysValidator), // a text field: no up/down arrows (see parseAmount)
  });

  protected readonly submitted = signal(false); // tried to save at least once?
  protected readonly saving = signal(false); // waiting for the backend?
  protected readonly errorKey = signal<string | null>(null); // why saving failed

  constructor() {
    // The form just opened: put the keyboard focus in its first field
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('input')?.focus());
  }

  // Error text (translation key) for a field, shown only after the first try
  protected fieldError(field: 'startDate' | 'days'): string | null {
    if (!this.submitted()) return null;
    const errors = this.form.controls[field].errors;
    if (!errors) return null;
    return field === 'startDate' ? 'membership.freeze.errors.startDateRequired' : errors['days'];
  }

  protected save(): void {
    if (this.saving()) return; // already saving
    this.submitted.set(true);
    this.errorKey.set(null);

    if (this.form.invalid) {
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }

    this.saving.set(true); // button shows "Saving…" and is disabled
    const { startDate, days } = this.form.getRawValue();

    // parseAmount(days)! : the validator already checked it is a whole number
    this.memberships
      .addFreeze(this.membershipId(), { startDate, days: parseAmount(days)! })
      .subscribe({
        next: () => this.saved.emit(), // the section closes the form and the page reloads
        error: (error: unknown) => {
          const status = error instanceof HttpErrorResponse ? error.status : -1; // -1 = not HTTP
          const code = error instanceof HttpErrorResponse ? errorCode(error.error) : null; // e.g. FREEZE_OVERLAP
          this.errorKey.set(freezeErrorKey(status, code));
          this.saving.set(false); // let the owner change the dates and try again
        },
      });
  }
}
