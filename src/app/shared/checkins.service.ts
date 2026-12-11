import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CheckInAnswer } from '../logic/checkin';
import { DayPassAnswer, DayPassRequest } from '../logic/day-pass';

// Check-ins at the front desk. Refusals come back as HTTP errors with a "code"
// (QR_EXPIRED, MEMBERSHIP_FROZEN, ALREADY_CHECKED_IN...); the desk page turns them into a result.
@Injectable({ providedIn: 'root' })
export class CheckInsService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api`;

  // The tablet scanned a QR code
  byQr(code: string): Observable<CheckInAnswer> {
    return this.http.post<CheckInAnswer>(`${this.api}/checkins`, { code });
  }

  // By hand, e.g. the member's phone is dead (same rules on the backend)
  byHand(memberId: number): Observable<CheckInAnswer> {
    return this.http.post<CheckInAnswer>(`${this.api}/members/${memberId}/checkins`, null);
  }

  // Sell a day pass (a member without a running membership, or a guest): it checks them in too
  sellDayPass(request: DayPassRequest): Observable<DayPassAnswer> {
    return this.http.post<DayPassAnswer>(`${this.api}/day-passes`, request);
  }
}
