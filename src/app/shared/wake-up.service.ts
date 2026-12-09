import { computed, Injectable, signal } from '@angular/core';

// After this long without an answer, we say that the server is probably waking up
export const WAKE_UP_NOTE_AFTER_MS = 5000;

// Render's free plan puts the backend to sleep when nobody uses it for a while.
// The first request then waits 30–60 s while the server starts again.
// This service counts the API requests that have waited longer than WAKE_UP_NOTE_AFTER_MS,
// so the app shell can show "The server is waking up…" (see wakeUpInterceptor and app.html).
@Injectable({ providedIn: 'root' })
export class WakeUpService {
  // How many requests are on their way AND already slow
  private readonly slowRequests = signal(0);

  // true while at least one request is slow → show the note
  readonly wakingUp = computed(() => this.slowRequests() > 0);

  // Call when a request starts. Call the returned function when it ends
  // (answer, error or cancelled); calling it twice does nothing the second time.
  track(): () => void {
    let slow = false; // has this request been counted as slow?
    let ended = false; // has the request ended already?

    // After 5 s without an answer: count this request as slow
    const timer = setTimeout(() => {
      slow = true;
      this.slowRequests.update((n) => n + 1);
    }, WAKE_UP_NOTE_AFTER_MS);

    return () => {
      if (ended) return; // only once
      ended = true;
      clearTimeout(timer); // fast answer: never counted
      if (slow) this.slowRequests.update((n) => n - 1); // slow answer: not slow anymore
    };
  }
}
