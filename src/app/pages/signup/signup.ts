import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, ElementRef, inject, Injector, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { startPageForRole } from '../../logic/auth';
import { isValidPhone, normalizePhone, signupErrorKey } from '../../logic/signup';
import { AuthService } from '../../shared/auth.service';
import { PasswordToggle } from '../../shared/password-toggle/password-toggle';

// The fields of the form (used to look up their error messages)
type SignupField = 'fullName' | 'email' | 'phone' | 'password' | 'repeat';

// Phone is optional: empty is fine, otherwise it must be a valid number (spaces allowed)
function phoneValidator(control: AbstractControl<string>): ValidationErrors | null {
  const text = control.value.trim();
  return text === '' || isValidPhone(normalizePhone(text)) ? null : { phone: true };
}

// Checks the WHOLE form: both passwords must be the same.
// (A single field can't know the other one's value, so this goes on the group.)
function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, repeat } = group.value as { password: string; repeat: string };
  return password === repeat ? null : { mismatch: true };
}

// Sign-up page: creates a MEMBER account that waits for the owner's approval,
// then logs in automatically and opens /me
@Component({
  selector: 'app-signup-page',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, PasswordToggle], // used in the template
  templateUrl: './signup.html',
})
export class SignupPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector); // needed by afterNextRender outside the constructor
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef); // this page's HTML

  // The form and its rules (the same limits as the backend)
  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      fullName: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', phoneValidator],
      password: ['', [Validators.required, Validators.minLength(10)]],
      repeat: ['', Validators.required],
    },
    { validators: passwordsMatch }, // rule for the whole form
  );

  protected readonly submitted = signal(false); // tried to send at least once?
  protected readonly sending = signal(false); // waiting for the backend?
  protected readonly serverErrorKey = signal<string | null>(null); // message from a failed sign-up
  protected readonly showPassword = signal(false); // eye buttons
  protected readonly showRepeat = signal(false);

  // Error text (translation key) for a field, or null if it's fine.
  // Shown only after the first try, so we don't nag while the user is still typing.
  protected errorKey(field: SignupField): string | null {
    if (!this.submitted()) return null;
    const errors = this.form.controls[field].errors;

    if (errors?.['required']) return `signup.errors.${field}Required`;
    if (errors?.['maxlength']) return 'signup.errors.fullNameLong';
    if (errors?.['email']) return 'signup.errors.emailInvalid';
    if (errors?.['phone']) return 'signup.errors.phoneInvalid';
    if (errors?.['minlength']) return 'signup.errors.passwordShort';
    if (field === 'repeat' && this.form.errors?.['mismatch']) return 'signup.errors.mismatch';
    return null;
  }

  // ids for aria-describedby: the hint (if any) and the error (if shown).
  // Screen readers read them after the label, e.g. "Phone, optional. For WhatsApp... Enter the number..."
  protected describedBy(field: SignupField, hintId?: string): string | null {
    const ids = [hintId, this.errorKey(field) ? `${field}-error` : undefined].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  protected submit(): void {
    if (this.sending()) return; // already waiting
    this.submitted.set(true); // from now on, show field errors
    this.serverErrorKey.set(null);
    this.showPassword.set(false); // hide both passwords again
    this.showRepeat.set(false);

    // Something is wrong: after the errors are drawn, focus the first wrong field
    if (this.form.invalid) {
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }

    this.sending.set(true);
    const { fullName, email, phone, password } = this.form.getRawValue();
    const phoneNumber = phone.trim() ? normalizePhone(phone) : null; // empty → null (not "")

    this.auth.register({ fullName: fullName.trim(), email, phoneNumber, password }).subscribe({
      // Account created AND logged in: open the member's page (/me)
      next: (role) => this.router.navigateByUrl(startPageForRole(role)),
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : -1; // -1 = not HTTP
        this.serverErrorKey.set(signupErrorKey(status));
        this.sending.set(false); // let the user try again
      },
    });
  }
}
