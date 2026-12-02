import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { LatestCheckIn } from '../logic/checkin';

// What GET /api/me/qr answers
export interface QrAnswer {
  code: string; // "ED1.<memberId>.<window>.<signature>"
  expiresAt: string; // when this code's 30-second window ends
  serverTime: string; // the server's "now", to fix the phone's clock
}

// The member's live QR code (the card keeps its own state)
@Injectable({ providedIn: 'root' })
export class QrService {
  private readonly http = inject(HttpClient);

  // A 403 with a code (QR_FROZEN, QR_EXPIRED...) means: no code right now
  myCode(): Observable<QrAnswer> {
    return this.http.get<QrAnswer>(`${environment.apiUrl}/api/me/qr`);
  }

  // The member's newest check-in; null when they have none yet (the backend answers 204, no body)
  myLatestCheckIn(): Observable<LatestCheckIn | null> {
    return this.http.get<LatestCheckIn | null>(`${environment.apiUrl}/api/me/checkins/latest`);
  }
}
