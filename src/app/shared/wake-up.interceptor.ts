import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer, finalize } from 'rxjs';
import { environment } from '../../environments/environment';
import { WakeUpService } from './wake-up.service';

// Runs for EVERY request made with HttpClient (registered in app.config.ts).
// Tells WakeUpService when a call to OUR API starts and ends, so a slow answer
// (the sleeping Render server starting up) shows a friendly note.
// It never stops a request: there is no time limit, the request simply waits.
export const wakeUpInterceptor: HttpInterceptorFn = (request, next) => {
  // Only our API can be asleep (not the translation files)
  if (!request.url.startsWith(`${environment.apiUrl}/`)) return next(request);

  const wakeUp = inject(WakeUpService); // inject() must run here, not later inside defer

  // defer: start the 5 s clock when the request is really sent (on subscribe)
  return defer(() => {
    const ended = wakeUp.track();
    // finalize: runs on answer, on error and when the caller cancels
    return next(request).pipe(finalize(ended));
  });
};
