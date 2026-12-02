import { HttpClient } from '@angular/common/http';
import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { BusyAnswer } from '../logic/busy';
import { LoadState } from '../logic/load-state';

// Refresh "how busy" this often while the page is visible
export const BUSY_REFRESH_MS = 60_000;

// The live "how busy" data, refreshed every minute while the page is visible.
// NOT providedIn 'root': each screen that shows it lists it in its own "providers",
// so it starts with that screen and stops by itself when the screen goes away.
@Injectable()
export class BusyFeed {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  // loading (first time only), error (first time only), or ready with the data
  private readonly current = signal<LoadState<BusyAnswer>>({ status: 'loading' });
  readonly state = this.current.asReadonly();

  // A refresh failed while older data is shown (the old data stays on the screen)
  private readonly failed = signal(false);
  readonly refreshFailed = this.failed.asReadonly();

  private timer?: ReturnType<typeof setInterval>;
  private request?: Subscription;

  constructor() {
    this.start();

    // Hidden tab: no requests. Back: fresh data at once, then every minute again.
    const onVisibility = () => {
      if (this.document.visibilityState === 'hidden') this.stop();
      else this.start();
    };
    this.document.addEventListener('visibilitychange', onVisibility);

    // The screen went away: stop everything
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.stop();
    });
  }

  // "Try again" button (after the first load failed)
  retry(): void {
    this.current.set({ status: 'loading' });
    this.load();
  }

  private start(): void {
    this.stop();
    this.load();
    this.timer = setInterval(() => this.load(), BUSY_REFRESH_MS);
  }

  private stop(): void {
    clearInterval(this.timer);
    this.request?.unsubscribe();
  }

  private load(): void {
    this.request?.unsubscribe(); // never two at once
    this.request = this.http.get<BusyAnswer>(`${environment.apiUrl}/api/busy`).subscribe({
      next: (answer) => {
        this.failed.set(false);
        this.current.set({ status: 'ready', data: answer });
      },
      error: () => {
        // Data on the screen already: keep it and say it couldn't be updated.
        // Nothing yet: show the error with "Try again".
        if (this.current().status === 'ready') this.failed.set(true);
        else this.current.set({ status: 'error' });
      },
    });
  }
}
