import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { loginAs } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { MyCardPage } from './me';

const ME_URL = `${environment.apiUrl}/api/auth/me`;
const WAITING = 'Your account is waiting for approval.';

describe('MyCardPage', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [MyCardPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  // Open the page; it asks /api/auth/me for the current status right away
  async function render() {
    const fixture = TestBed.createComponent(MyCardPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, me: backend.expectOne(ME_URL) };
  }

  it('shows the "waiting for approval" message to a PENDING member', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const { el, me } = await render();

    // Shown immediately from the saved status, before the backend answers
    expect(el.textContent).toContain(WAITING);
    expect(el.textContent).toContain('Pay your membership at the front desk');

    me.flush({ email: 'new@empire-desk.test', role: 'MEMBER', status: 'PENDING' });
  });

  it('shows "card coming soon" (not "waiting") to an ACTIVE member, never a blank page', async () => {
    loginAs('MEMBER', 'mira@empire-desk.test', 'ACTIVE');
    const { el, me } = await render();
    me.flush({ email: 'mira@empire-desk.test', role: 'MEMBER', status: 'ACTIVE' });

    expect(el.textContent).not.toContain(WAITING);
    expect(el.textContent).toContain('Your QR card will appear here soon.');
  });

  it('hides the message when the backend says the account was approved', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const { fixture, el, me } = await render();

    me.flush({ email: 'new@empire-desk.test', role: 'MEMBER', status: 'ACTIVE' }); // owner approved
    await fixture.whenStable();

    expect(el.textContent).not.toContain(WAITING);
    expect(el.textContent).toContain('Your QR card will appear here soon.');
  });

  it('keeps showing the saved status when the check fails', async () => {
    loginAs('MEMBER', 'new@empire-desk.test', 'PENDING');
    const { fixture, el, me } = await render();

    me.error(new ProgressEvent('error')); // server unreachable
    await fixture.whenStable();

    expect(el.textContent).toContain(WAITING); // no blank screen, no crash
  });
});
