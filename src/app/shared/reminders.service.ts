import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Reminder } from '../logic/reminders';

// Renewal reminders (OWNER). The /reminders page keeps its own state.
@Injectable({ providedIn: 'root' })
export class RemindersService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api`;

  // Who to remind: ending soon, or ended in the last 14 days and not renewed
  list(): Observable<Reminder[]> {
    return this.http.get<Reminder[]>(`${this.api}/reminders`);
  }

  // The owner marks "reminded now" (after opening WhatsApp or email); answers with the saved time
  markReminded(membershipId: number): Observable<{ membershipId: number; remindedAt: string }> {
    return this.http.post<{ membershipId: number; remindedAt: string }>(
      `${this.api}/memberships/${membershipId}/reminders`,
      null,
    );
  }
}
