import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { MEMBERSHIP_PLANS, MembershipPlan, todayInGym } from '../../logic/membership';
import {
  canAddAnyway,
  detailsFormValues,
  Duplicate,
  duplicateOf,
  editMemberRequest,
  NewMemberField,
  newMemberErrorKey,
  newMemberErrors,
  newMemberRequest,
} from '../../logic/new-member';
import { DateInWordsPipe } from '../date-in-words.pipe';
import { InfoService } from '../info.service';
import { LanguageService } from '../language.service';
import { Member, MembersService } from '../members.service';
import { fillAmountFromPrices } from '../price-fill';

// "New member": a short form for a walk-in (name, phone, email, optionally the first
// membership). Used on /members and on /desk; the page decides what happens after saving
// (open the member's page, or "Check in now"). The rules are in logic/new-member.ts.
// With [member] it is the "Edit details" form instead: the same fields, filled in,
// without the membership part (used on the member's page).
@Component({
  selector: 'app-new-member',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, DateInWordsPipe], // used in the template
  templateUrl: './new-member.html',
  styleUrl: './new-member.scss',
})
export class NewMember implements OnInit {
  readonly member = input<Member | null>(null); // given = edit this member; null = a new one
  readonly created = output<Member>(); // saved: the new member (from the backend)
  readonly updated = output<Member>(); // edited: the member as saved (from the backend)
  readonly cancelled = output<void>(); // "Cancel" or Escape

  private readonly members = inject(MembersService);
  private readonly injector = inject(Injector); // for afterNextRender outside the constructor
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly info = inject(InfoService);
  protected readonly language = inject(LanguageService).language; // for the date in words

  protected readonly plans = MEMBERSHIP_PLANS; // the options of the select, shortest first

  // All fields; the checks are the pure rule newMemberErrors (not Angular validators),
  // so the same rule is tested on its own
  protected readonly form = this.fb.group({
    fullName: '',
    phone: '',
    email: '',
    withMembership: false, // "Add the first membership now"
    plan: this.fb.control<MembershipPlan>('MONTH_1'),
    startDate: todayInGym(new Date()), // default: today
    amountPaid: '', // a text field: no up/down arrows (see parseAmount)
  });

  protected readonly submitted = signal(false); // tried to save at least once?
  protected readonly saving = signal(false); // waiting for the backend?
  protected readonly errorKey = signal<string | null>(null); // why saving failed
  protected readonly duplicate = signal<Duplicate | null>(null); // "may already be a member"
  protected readonly canAddAnyway = canAddAnyway; // for the template: "Add anyway" or not

  protected readonly editing = computed(() => this.member() !== null); // edit mode?
  // A member with a login signs in with the email: it can't be changed (the backend refuses too)
  protected readonly emailLocked = computed(() => this.member()?.hasLogin === true);

  // Do we know the prices? Then the hint says the amount comes from the price list
  protected readonly hasPrices = computed(() => Object.keys(this.info.prices()).length > 0);

  constructor() {
    // "Amount paid" = the chosen plan's price (the desk can still change it)
    fillAmountFromPrices(this.form.controls.plan, this.form.controls.amountPaid);

    // The form just opened: put the cursor in the name field
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#nm-name')?.focus());
  }

  // Inputs are set now (not yet in the constructor): fill in the member's current details
  ngOnInit(): void {
    const member = this.member();
    if (member) this.form.patchValue(detailsFormValues(member));
  }

  // The texts that differ between "New member" and "Edit details" (e.g. the title)
  protected text(key: string): string {
    return (this.editing() ? 'editMember.' : 'newMember.') + key;
  }

  // Error text (translation key) for a field, shown only after the first try
  protected fieldError(field: NewMemberField): string | null {
    if (!this.submitted()) return null;
    return newMemberErrors(this.form.getRawValue())[field] ?? null;
  }

  // addAnyway = true: "Add anyway" after the phone warning (a family shares the phone)
  protected save(addAnyway = false): void {
    if (this.saving()) return; // already saving (e.g. Enter pressed twice)
    this.submitted.set(true);
    this.errorKey.set(null);
    this.duplicate.set(null);

    const values = this.form.getRawValue();
    if (Object.keys(newMemberErrors(values)).length > 0) {
      // After the errors are drawn, focus the first wrong field
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }

    this.saving.set(true); // button shows "Saving…" and is disabled
    const member = this.member();
    const request = member
      ? this.members.update(member.id, editMemberRequest(values, addAnyway)) // edit
      : this.members.create(newMemberRequest(values, addAnyway)); // new member
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        if (member) this.updated.emit(saved);
        else this.created.emit(saved); // the page takes over
      },
      error: (error: unknown) => {
        const http = error instanceof HttpErrorResponse ? error : null;
        const status = http?.status ?? -1; // -1 = not an HTTP error
        const duplicate = duplicateOf(status, http?.error);
        if (duplicate)
          this.duplicate.set(duplicate); // warning with a link
        else this.errorKey.set(newMemberErrorKey(status, http?.error));
        this.saving.set(false); // let them fix it and try again
      },
    });
  }
}
