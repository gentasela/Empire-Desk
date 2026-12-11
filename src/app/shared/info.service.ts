import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { Prices, readPrices } from '../logic/prices';

// GET /api/info: small public facts from the backend, asked once when the app starts.
// Is this a demo? (then the footer and the login page say the data is invented)
// And the price list (the membership forms fill in "Amount paid" with it).
@Injectable({ providedIn: 'root' })
export class InfoService {
  private readonly http = inject(HttpClient);

  // false until the answer comes, and when it doesn't come (then the app is just not a demo)
  private readonly demo = signal(false);
  readonly demoMode = this.demo.asReadonly();

  // Empty until the answer comes (then the forms just leave the amount empty)
  private readonly priceList = signal<Prices>({});
  readonly prices = this.priceList.asReadonly();

  private asked = false;

  // Ask once (several places may call this; only the first one sends a request)
  load(): void {
    if (this.asked) return;
    this.asked = true;
    this.http
      .get<{ demoMode?: unknown; prices?: unknown }>(`${environment.apiUrl}/api/info`)
      .subscribe({
        next: (info) => {
          this.demo.set(info?.demoMode === true); // only a real true counts
          this.priceList.set(readPrices(info?.prices)); // checked plan by plan
        },
        error: () => this.demo.set(false),
      });
  }
}
