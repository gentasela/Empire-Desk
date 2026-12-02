import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { StatsAnswer } from '../logic/stats';

// The owner's statistics (the /stats page keeps its own loading state)
@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);

  // GET /api/stats: OWNER only (others get 403)
  stats(): Observable<StatsAnswer> {
    return this.http.get<StatsAnswer>(`${environment.apiUrl}/api/stats`);
  }
}
