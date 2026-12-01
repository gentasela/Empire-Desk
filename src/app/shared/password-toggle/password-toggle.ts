import { Component, input, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

// Eye button that shows or hides a password. Reusable on every password field.
// The PARENT owns the "visible" value and switches the input's type, e.g.:
//   <div class="password-field">
//     <input id="password" [type]="showPassword() ? 'text' : 'password'" />
//     <app-password-toggle controls="password" [(visible)]="showPassword" />
//   </div>
// The wrapper must be position: relative; the button sits on the right inside it.
@Component({
  selector: 'app-password-toggle',
  imports: [TranslatePipe], // translate in the template
  styleUrl: './password-toggle.scss',
  template: `
    <!-- type="button": a normal button, so clicking it never submits the form.
         The label stays the same; aria-pressed tells screen readers if it's on. -->
    <button
      type="button"
      class="toggle"
      [attr.aria-controls]="controls()"
      [attr.aria-pressed]="visible()"
      [attr.aria-label]="'password.show' | translate"
      (click)="visible.set(!visible())"
    >
      <!-- Icons are decoration only: the aria-label says what the button does -->
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <!-- Eye: outline + pupil -->
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        @if (visible()) {
          <!-- Password is visible: cross the eye out (click to hide it again) -->
          <path d="M3 3l18 18" />
        }
      </svg>
    </button>
  `,
})
export class PasswordToggle {
  // id of the password input this button controls (for aria-controls)
  readonly controls = input.required<string>();

  // Is the password shown? model() = a two-way value: the parent passes it
  // in with [(visible)], and the button changes it when clicked.
  readonly visible = model(false);
}
