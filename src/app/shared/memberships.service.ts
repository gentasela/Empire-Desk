import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Membership } from '../logic/membership';

// The membership API calls. The pages keep their own loading/error state.
@Injectable({ providedIn: 'root' })
export class MembershipsService {
  private readonly http = inject(HttpClient);

  // OWNER only: all memberships of one member, newest first, each with status and days left
  forMember(memberId: number): Observable<Membership[]> {
    return this.http.get<Membership[]>(`${environment.apiUrl}/api/members/${memberId}/memberships`);
  }
}
