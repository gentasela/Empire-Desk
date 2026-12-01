import { Component, computed, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../shared/auth.service';

// The member's own page. While the account waits for the owner's approval
// it shows a "waiting" message; once approved, a "card coming soon" message
// (the QR card itself comes in a later step).
@Component({
  selector: 'app-me-page',
  imports: [TranslatePipe], // the translate pipe in the template
  host: { class: 'page' }, // normal page width (see styles.scss)
  template: `
    <h1>{{ 'pages.me' | translate }}</h1>

    @if (pending()) {
      <!-- No QR card yet: explain what to do next -->
      <div class="pending">
        <p class="label">{{ 'me.pendingLabel' | translate }}</p>
        <p class="pending-text">{{ 'me.pending' | translate }}</p>
      </div>
    } @else {
      <!-- Approved: the QR card comes in a later step. Until then a friendly
           message, so the page is never blank under the title. -->
      <div class="state-box">
        <p>{{ 'me.cardSoon' | translate }}</p>
      </div>
    }
  `,
  styles: `
    @use 'variables' as *;

    // A calm card with a gold line on the left (it's information, not an error)
    .pending {
      max-width: 36rem;
      padding: $space-6;
      border-left: 3px solid $color-gold;
      background: $color-surface;
    }

    .pending-text {
      margin: 0;
    }
  `,
})
export class MyCardPage {
  private readonly auth = inject(AuthService);

  // Waiting for approval? Updates by itself when the status changes.
  protected readonly pending = computed(() => this.auth.user()?.status === 'PENDING');

  constructor() {
    // The page shows the saved status right away (never a blank screen), and asks
    // the backend in the background whether the owner has approved the account since.
    this.auth.refreshStatus().subscribe({
      // If it fails, we simply keep the saved status. (A 401 is handled by the interceptor.)
      error: () => {},
    });
  }
}
