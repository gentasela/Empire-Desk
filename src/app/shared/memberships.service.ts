import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Membership, MembershipPlan } from '../logic/membership';

// What the "Add membership" form sends. No end date: the backend calculates it.
export interface NewMembership {
  plan: MembershipPlan;
  startDate: string; // "2026-12-01"
  amountPaid: number; // whole denars
}

// The membership API calls. The pages keep their own loading/error state.
@Injectable({ providedIn: 'root' })
export class MembershipsService {
  private readonly http = inject(HttpClient);

  // OWNER only: all memberships of one member, newest first, each with status and days left
  forMember(memberId: number): Observable<Membership[]> {
    return this.http.get<Membership[]>(`${environment.apiUrl}/api/members/${memberId}/memberships`);
  }

  // OWNER only: add a membership; the answer has the end date and status the backend calculated
  create(memberId: number, membership: NewMembership): Observable<Membership> {
    return this.http.post<Membership>(
      `${environment.apiUrl}/api/members/${memberId}/memberships`,
      membership,
    );
  }
}
