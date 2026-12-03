import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

// GET /api/info: small public facts from the backend, asked once when the app starts.
// For now: is this a demo? (then the footer and the login page say the data is invented)
@Injectable({ providedIn: 'root' })
export class InfoService {
  private readonly http = inject(HttpClient);

  // false until the answer comes, and when it doesn't come (then the app is just not a demo)
  private readonly demo = signal(false);
  readonly demoMode = this.demo.asReadonly();

  private asked = false;

  // Ask once (several places may call this; only the first one sends a request)
  load(): void {
    if (this.asked) return;
    this.asked = true;
    this.http.get<{ demoMode?: unknown }>(`${environment.apiUrl}/api/info`).subscribe({
      next: (info) => this.demo.set(info?.demoMode === true), // only a real true counts
      error: () => this.demo.set(false),
    });
  }
}
