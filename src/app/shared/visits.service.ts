import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { VisitDay } from '../logic/visits';

// The days with visits (last 12 months, oldest first) for the visit calendar
@Injectable({ providedIn: 'root' })
export class VisitsService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api`;

  // The logged-in member's own days (MEMBER)
  myDays(): Observable<VisitDay[]> {
    return this.http.get<VisitDay[]>(`${this.api}/me/visit-days`);
  }

  // One member's days (OWNER, DESK)
  memberDays(memberId: number): Observable<VisitDay[]> {
    return this.http.get<VisitDay[]>(`${this.api}/members/${memberId}/visit-days`);
  }
}
