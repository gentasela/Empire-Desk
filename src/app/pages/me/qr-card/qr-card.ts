import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { create } from 'qrcode';
import { Subscription } from 'rxjs';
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

  private timer?: ReturnType<typeof setInterval>;
  private request?: Subscription;
  private refreshing = false; // a background refresh is running
  private wakeLock: WakeLockSentinel | null = null;

  constructor() {
    this.load(true);
    this.startTicking();
    this.keepScreenOn();

    // Page Visibility: hidden tab or locked phone → pause; back → get a fresh code
    const onVisibility = () => this.onVisibilityChange();
    this.document.addEventListener('visibilitychange', onVisibility);

    // Leaving the page: stop everything
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.stopTicking();
      this.request?.unsubscribe();
      this.releaseScreen();
    });
  }

  // "Try again" button
  protected retry(): void {
    this.load(true);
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
      this.request?.unsubscribe();
      this.refreshing = false;
      this.releaseScreen();
      return;
    }
    // Visible again: the old code is probably expired → hide it and get a new one now
    this.localNow.set(Date.now());
    this.load(true);
    this.startTicking();
    this.keepScreenOn(); // the browser drops the wake lock when the page is hidden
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
