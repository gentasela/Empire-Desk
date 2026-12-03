import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { loginErrorKey, startPageForRole } from '../../logic/auth';
import { AuthService } from '../../shared/auth.service';
import { InfoService } from '../../shared/info.service';
import { PasswordToggle } from '../../shared/password-toggle/password-toggle';

// Login page: email + password, sends them to the backend,
// then opens the start page for the user's role
@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, PasswordToggle], // used in the template
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  protected readonly info = inject(InfoService); // is this a demo? (the app asked when it started)
  private readonly router = inject(Router);
  private readonly injector = inject(Injector); // needed by afterNextRender outside the constructor

  // The form and its rules. NonNullable: a field is '' when empty, never null.
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  // The two inputs, so we can move focus to the first wrong one
  private readonly emailInput = viewChild.required<ElementRef<HTMLInputElement>>('emailInput');
  private readonly passwordInput =
    viewChild.required<ElementRef<HTMLInputElement>>('passwordInput');

  protected readonly submitted = signal(false); // tried to send at least once?
  protected readonly sending = signal(false); // waiting for the backend?
  protected readonly serverErrorKey = signal<string | null>(null); // message from a failed login
  protected readonly showPassword = signal(false); // eye button: password readable?

  // Error text (translation key) for the email field, or null if fine.
  // Shown only after the first try, so we don't nag while the user is still typing.
  protected emailErrorKey(): string | null {
    const errors = this.form.controls.email.errors;
    if (!this.submitted() || !errors) return null;
    return errors['required'] ? 'login.errors.emailRequired' : 'login.errors.emailInvalid';
  }

  protected passwordErrorKey(): string | null {
    const errors = this.form.controls.password.errors;
    if (!this.submitted() || !errors) return null;
    return 'login.errors.passwordRequired'; // the only rule for the password
  }

  protected submit(): void {
    if (this.sending()) return; // already waiting (e.g. Enter pressed twice)
    this.showPassword.set(false); // hide the password again, nobody should read it over your shoulder
    this.submitted.set(true); // from now on, show field errors
    this.serverErrorKey.set(null); // hide the old message

    // Something is wrong: focus the first wrong field. The screen reader then
    // reads its label and its error (thanks to aria-describedby).
    // afterNextRender: wait until the error text is drawn, THEN focus.
    if (this.form.invalid) {
      const first = this.form.controls.email.invalid ? this.emailInput() : this.passwordInput();
      afterNextRender(() => first.nativeElement.focus(), { injector: this.injector });
      return;
    }

    this.sending.set(true); // button shows "Logging in…" and is disabled
    const { email, password } = this.form.getRawValue();

    this.auth.login(email, password).subscribe({
      // Success: open the page for this role (e.g. OWNER → /members)
      next: (role) => this.router.navigateByUrl(startPageForRole(role)),
      // Failure: pick the message by status code (0 = no answer from the server)
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : -1; // -1 = not HTTP
        this.serverErrorKey.set(loginErrorKey(status));
        this.sending.set(false); // let the user try again
      },
    });
  }
}
