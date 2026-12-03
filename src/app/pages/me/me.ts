import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LoadState } from '../../logic/load-state';
import { endDateKey, formatDate } from '../../logic/membership';
import { hasQrCode, qrBlockedKey } from '../../logic/qr';
import { AuthService, MyMembership } from '../../shared/auth.service';
import { LanguageService } from '../../shared/language.service';
import { MembershipBadge } from '../../shared/membership-badge/membership-badge';
import { VisitsPanel } from '../../shared/visits-panel/visits-panel';
import { QrCard } from './qr-card/qr-card';

// The member's own page.
// - Waiting for approval: a "waiting" message.
// - Approved: their current membership (badge + end date, or "ask at the desk"),
//   then the live QR card (ACTIVE / EXPIRING) or why there is no code right now.
@Component({
  selector: 'app-me-page',
  imports: [TranslatePipe, MembershipBadge, QrCard, VisitsPanel], // used in the template
  host: { class: 'page' }, // normal page width (see styles.scss)
  templateUrl: './me.html',
  styleUrl: './me.scss',
})
export class MyCardPage {
  private readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService).language; // dates follow the app language

  // Waiting for approval? Updates by itself when the status changes.
  protected readonly pending = computed(() => this.auth.user()?.status === 'PENDING');

  // The membership from /api/auth/me: loading, error or ready
  protected readonly membership = signal<LoadState<MyMembership>>({ status: 'loading' });

  // The backend refused a QR code (e.g. "QR_FROZEN", the membership changed since
  // the page opened). Then the reason is shown instead of the card.
  protected readonly qrRefusedCode = signal<string | null>(null);

  // Pure helpers, so the template can use them
  protected readonly endDateKey = endDateKey;
  protected readonly formatDate = formatDate;
  protected readonly hasQrCode = hasQrCode;
  protected readonly qrBlockedKey = qrBlockedKey;

  // The date in "paused until …" / "starts on …" (empty when there is none)
  protected blockedDate(membership: MyMembership): string {
    const date = membership.status === 'UPCOMING' ? membership.startDate : membership.frozenUntil;
    return date ? formatDate(date, this.language()) : '';
  }

  // The QR card got a 403 with a code: show why, and load the membership again
  protected onQrBlocked(code: string): void {
    this.qrRefusedCode.set(code);
    this.load(false);
  }

  private request?: Subscription;

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe()); // leaving: stop waiting
  }

  // Ask the backend: the account status (approved yet?) and the membership.
  // Also used by the "Try again" button (which also forgets an old QR refusal).
  protected load(forgetRefusal = true): void {
    if (forgetRefusal) this.qrRefusedCode.set(null);
    this.request?.unsubscribe();
    this.membership.set({ status: 'loading' });
    this.request = this.auth.refreshMe().subscribe({
      next: (membership) => this.membership.set({ status: 'ready', data: membership }),
      // The saved account status is still shown; only the membership part shows the error.
      // (A 401 is handled by the interceptor: it logs out.)
      error: () => this.membership.set({ status: 'error' }),
    });
  }
}
