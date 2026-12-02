import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { create } from 'qrcode';
import { Subscription } from 'rxjs';
import { cardView, isNewCheckIn, LatestCheckIn, timeInGym } from '../../../logic/checkin';
import { LoadState } from '../../../logic/load-state';
import { errorCode } from '../../../logic/membership';
import {
  clockOffset,
  clockText,
  countdownFraction,
  isStale,
  qrPath,
  qrViewSize,
  secondsLeft,
  serverNow,
  shouldRefresh,
} from '../../../logic/qr';
import { QrService } from '../../../shared/qr.service';

// A code ready to show: the drawing plus when it runs out
interface ShownCode {
  expiresAt: string;
  path: string; // SVG path of all dark squares
  viewSize: number; // squares per side, quiet zone included
}

// How often the countdown and clock update (4 times a second: smooth, but cheap)
const TICK_MS = 250;

// How often the card asks "was I checked in?" while it is visible
export const CHECKIN_POLL_MS = 3000;

// How long "✓ Checked in" stays on the card before the QR comes back
export const CHECKED_IN_MS = 5000;

// Length of the countdown ring's circle (2 × π × radius 19), for stroke-dasharray
export const RING_LENGTH = 2 * Math.PI * 19;

// The live check-in card: a QR that changes every 30 seconds, a gold countdown ring,
// a clock with seconds and the member's name. Only shown for ACTIVE / EXPIRING members.
@Component({
  selector: 'app-qr-card',
  imports: [TranslatePipe], // translate in the template
  templateUrl: './qr-card.html',
  styleUrl: './qr-card.scss',
})
export class QrCard {
  readonly name = input.required<string>(); // shown under the QR
  readonly blocked = output<string>(); // the backend said no (e.g. "QR_FROZEN"): /me reloads

  private readonly qr = inject(QrService);
  private readonly document = inject(DOCUMENT);

  protected readonly state = signal<LoadState<ShownCode>>({ status: 'loading' });

  // The phone's clock (updated every tick) and how far it is from the server's
  private readonly localNow = signal(Date.now());
  private readonly offset = signal(0);
  private readonly now = computed(() => serverNow(this.localNow(), this.offset()));

  // What the template shows; all calculated by the pure rules in logic/qr.ts
  protected readonly ringLength = RING_LENGTH;
  protected readonly seconds = computed(() =>
    this.whenReady((c) => secondsLeft(c.expiresAt, this.now())),
  );
  protected readonly ringOffset = computed(() =>
    this.whenReady((c) => RING_LENGTH * (1 - countdownFraction(c.expiresAt, this.now()))),
  );
  protected readonly clock = computed(() => clockText(this.now()));

  // While the green "✓ Checked in" is shown: its time ("18:05") and until when (phone clock, ms)
  protected readonly checkedIn = signal<{ time: string; until: number } | null>(null);

  // The member's newest check-in (from the questions every 3 seconds); null = none yet
  private readonly latest = signal<LatestCheckIn | null>(null);
  // The member pressed "Show my code" while "You're in" was shown
  private readonly showCode = signal(false);

  // What the card shows: the green overlay, the calm "You're in", or the QR (logic/checkin.ts).
  // now() moves every tick, so after 2 hours the QR comes back by itself.
  protected readonly view = computed(() =>
    cardView({
      celebrating: this.checkedIn() !== null,
      latest: this.latest(),
      now: this.now(),
      showCode: this.showCode(),
    }),
  );

  // "00:14" for "You're in"
  protected readonly latestTime = computed(() => {
    const latest = this.latest();
    return latest ? timeInGym(latest.checkedInAt) : '';
  });

  // The card's heading: gets the focus after "Show my code" (the button is gone then)
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  private timer?: ReturnType<typeof setInterval>;
  private request?: Subscription;
  private refreshing = false; // a background refresh is running
  private wakeLock: WakeLockSentinel | null = null;

  // Asking for the newest check-in
  private pollTimer?: ReturnType<typeof setInterval>;
  private pollRequest?: Subscription;
  private polling = false; // a question is on its way: don't ask again yet
  // The newest check-in time already known. Set by the first answer, so a check-in from
  // before the card opened is never celebrated (it shows "You're in" instead). null = no answer yet.
  private lastSeen: number | null = null;

  constructor() {
    this.load(true);
    this.startTicking();
    this.startPolling();
    this.keepScreenOn();

    // Page Visibility: hidden tab or locked phone → pause; back → get a fresh code
    const onVisibility = () => this.onVisibilityChange();
    this.document.addEventListener('visibilitychange', onVisibility);

    // Leaving the page: stop everything
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.stopTicking();
      this.stopPolling();
      this.request?.unsubscribe();
      this.releaseScreen();
    });
  }

  // "Try again" button
  protected retry(): void {
    this.load(true);
  }

  // "Show my code": the QR comes back (e.g. the desk needs to scan again)
  protected showMyCode(): void {
    this.showCode.set(true);
    this.heading().nativeElement.focus(); // the button disappears: keep the keyboard focus on the card
  }

  // A value from the shown code, or 0 while there is none
  private whenReady(read: (code: ShownCode) => number): number {
    const state = this.state();
    return state.status === 'ready' ? read(state.data) : 0;
  }

  // Get a code. showLoading = hide the old code while waiting (first time, or it's too old);
  // otherwise the old code stays visible until the new one arrives (the desk still accepts it).
  private load(showLoading: boolean): void {
    this.request?.unsubscribe();
    if (showLoading) this.state.set({ status: 'loading' });
    this.refreshing = true;

    this.request = this.qr.myCode().subscribe({
      next: (answer) => {
        this.refreshing = false;
        this.offset.set(clockOffset(answer.serverTime, Date.now())); // fix the phone's clock
        this.localNow.set(Date.now());

        // The library only calculates the grid of squares; we draw it ourselves as SVG
        const grid = create(answer.code, { errorCorrectionLevel: 'M' }).modules;
        this.state.set({
          status: 'ready',
          data: {
            expiresAt: answer.expiresAt,
            path: qrPath(grid.size, (row, col) => grid.get(row, col) === 1),
            viewSize: qrViewSize(grid.size),
          },
        });
      },
      error: (error: unknown) => {
        this.refreshing = false;
        const code = error instanceof HttpErrorResponse ? errorCode(error.error) : null;
        if (error instanceof HttpErrorResponse && error.status === 403 && code) {
          this.blocked.emit(code); // e.g. frozen since the page opened: /me shows why
          return;
        }
        // Never keep showing a code we couldn't renew: hide it, offer "Try again"
        this.state.set({ status: 'error' });
      },
    });
  }

  // Every 250 ms: move the countdown and clock; get the next code when the window ends
  private tick(): void {
    this.localNow.set(Date.now());

    // "✓ Checked in" has been shown long enough: the QR comes back
    const shown = this.checkedIn();
    if (shown && Date.now() >= shown.until) this.checkedIn.set(null);

    const state = this.state();
    if (state.status !== 'ready') return;

    if (isStale(state.data.expiresAt, this.now())) {
      this.load(true); // far too old (e.g. after sleep): hide it right away
    } else if (shouldRefresh(state.data.expiresAt, this.now()) && !this.refreshing) {
      this.load(false); // the window ended: get the next code
    }
  }

  private startTicking(): void {
    this.stopTicking();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private stopTicking(): void {
    clearInterval(this.timer);
  }

  private onVisibilityChange(): void {
    if (this.document.visibilityState === 'hidden') {
      // Nobody can see the card: no timers, no requests (saves battery and data)
      this.stopTicking();
      this.stopPolling();
      this.request?.unsubscribe();
      this.refreshing = false;
      this.releaseScreen();
      return;
    }
    // Visible again: the old code is probably expired → hide it and get a new one now
    this.localNow.set(Date.now());
    this.load(true);
    this.startTicking();
    this.startPolling();
    this.keepScreenOn(); // the browser drops the wake lock when the page is hidden
  }

  // ---- "✓ Checked in" ----

  private startPolling(): void {
    this.stopPolling();
    this.poll(); // at once: a check-in less than 2 hours old shows "You're in" right away
    this.pollTimer = setInterval(() => this.poll(), CHECKIN_POLL_MS);
  }

  private stopPolling(): void {
    clearInterval(this.pollTimer);
    this.pollRequest?.unsubscribe();
    this.polling = false;
  }

  // Every 3 seconds: was I checked in? (one question at a time)
  private poll(): void {
    if (this.polling) return;
    this.polling = true;
    this.pollRequest = this.qr.myLatestCheckIn().subscribe({
      next: (latest) => {
        this.polling = false;
        this.latest.set(latest); // for "You're in" (and when the QR comes back)

        if (this.lastSeen === null) {
          // The first answer: whatever it is happened before the card opened. Remember it, don't celebrate.
          this.lastSeen = latest ? Date.parse(latest.checkedInAt) : 0;
          return;
        }
        // The rule (logic/checkin.ts): newer than what we saw, and from the last 2 minutes
        if (latest && isNewCheckIn(latest.checkedInAt, this.lastSeen, this.now())) {
          this.lastSeen = Date.parse(latest.checkedInAt); // celebrate each check-in only once
          this.showCode.set(false); // after the green overlay: "You're in", not the code
          this.showCheckedIn(timeInGym(latest.checkedInAt));
        }
      },
      // No answer this time: simply ask again in 3 seconds (the QR itself still works)
      error: () => (this.polling = false),
    });
  }

  // Show the green "✓ Checked in at 18:05" on top of the card; tick() hides it after 5 seconds
  private showCheckedIn(time: string): void {
    this.checkedIn.set({ time, until: Date.now() + CHECKED_IN_MS });
  }

  // Wake Lock API: keep the phone screen on while the card is shown.
  // Not every browser has it, and it can be refused (e.g. low battery): then we simply skip it.
  private keepScreenOn(): void {
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!wakeLock) return;
    wakeLock
      .request('screen')
      .then((sentinel) => (this.wakeLock = sentinel))
      .catch(() => {
        // refused or not allowed: the card works the same, the screen may just turn off
      });
  }

  private releaseScreen(): void {
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }
}
