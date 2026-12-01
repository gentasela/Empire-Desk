import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { provideTestTranslations } from '../../../../testing/translations';
import { PendingAccount } from '../../../shared/members.service';
import { PendingApprovals } from './pending-approvals';

const USERS_URL = `${environment.apiUrl}/api/users`;

const ARTA: PendingAccount = {
  id: 7,
  email: 'arta.berisha@empire-desk.test',
  fullName: 'Arta Berisha',
};
const BESNIK: PendingAccount = {
  id: 8,
  email: 'besnik.gashi@empire-desk.test',
  fullName: 'Besnik Gashi',
};

describe('PendingApprovals', () => {
  let fixture: ComponentFixture<PendingApprovals>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [PendingApprovals],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PendingApprovals);
    el = fixture.nativeElement;
    document.body.appendChild(el); // focus only works inside the page
    await fixture.whenStable();
  });

  afterEach(() => {
    el.remove();
    backend.verify();
  });

  // Answer the "who is waiting?" request
  async function answerList(accounts: PendingAccount[]): Promise<void> {
    const request = backend.expectOne((r) => r.url === USERS_URL);
    expect(request.request.params.get('status')).toBe('PENDING');
    request.flush(accounts);
    await fixture.whenStable();
  }

  // Find a button by its visible text in a person's row
  function buttonIn(account: PendingAccount, text: string): HTMLButtonElement {
    const row = Array.from(el.querySelectorAll('.pending-item')).find((li) =>
      li.textContent?.includes(account.fullName!),
    );
    return Array.from(row!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes(text),
    ) as HTMLButtonElement;
  }

  async function click(button: HTMLButtonElement): Promise<void> {
    button.click();
    await fixture.whenStable();
  }

  const status = () => el.querySelector('[role="status"]')?.textContent?.trim();
  const names = () =>
    Array.from(el.querySelectorAll('.pending-item strong')).map((s) => s.textContent);

  it('shows "Loading…", then the people waiting', async () => {
    expect(el.textContent).toContain('Loading sign-ups…');
    await answerList([ARTA, BESNIK]);
    expect(names()).toEqual(['Arta Berisha', 'Besnik Gashi']);
  });

  it('shows the name in bold with the email under it', async () => {
    await answerList([ARTA]);
    const row = el.querySelector('.pending-item')!;
    expect(row.querySelector('strong')?.textContent).toBe('Arta Berisha');
    expect(row.querySelector('.who span')?.textContent).toBe('arta.berisha@empire-desk.test');
  });

  it('shows the email only once when there is no name', async () => {
    await answerList([{ id: 9, email: 'noname@empire-desk.test', fullName: null }]);
    const row = el.querySelector('.pending-item')!;
    expect(row.querySelector('strong')?.textContent).toBe('noname@empire-desk.test');
    expect(row.querySelector('.who span')).toBeNull(); // not a second time
  });

  it('says so when nobody is waiting', async () => {
    await answerList([]);
    expect(el.textContent).toContain('No one is waiting for approval.');
  });

  it('shows an error with "Try again"', async () => {
    backend.expectOne((r) => r.url === USERS_URL).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el.textContent).toContain("Couldn't load the sign-ups.");

    await click(el.querySelector('.state-box button') as HTMLButtonElement);
    await answerList([ARTA]); // loaded again
    expect(names()).toEqual(['Arta Berisha']);
  });

  it("gives every button the person's name for screen readers", async () => {
    await answerList([ARTA]);
    expect(buttonIn(ARTA, 'Approve').textContent).toContain('Arta Berisha'); // (visually hidden)
  });

  it('approves: spinner while working, then the person disappears with a message', async () => {
    await answerList([ARTA, BESNIK]);
    await click(buttonIn(ARTA, 'Approve'));

    const request = backend.expectOne(`${USERS_URL}/7/approve`);
    expect(request.request.method).toBe('POST');
    const working = buttonIn(ARTA, 'Approving…');
    expect(working.querySelector('.spinner')).toBeTruthy();
    expect(working.disabled).toBe(true);

    request.flush({ id: 7, status: 'ACTIVE' });
    await fixture.whenStable();

    expect(names()).toEqual(['Besnik Gashi']); // Arta is gone
    expect(status()).toBe('Arta Berisha was approved.'); // read out (role="status")
    expect(document.activeElement?.id).toBe('approvals-title'); // focus isn't lost
  });

  it('asks before rejecting, and Cancel sends nothing', async () => {
    await answerList([ARTA]);
    await click(buttonIn(ARTA, 'Reject'));

    expect(el.textContent).toContain("Reject Arta Berisha? They won't be able to log in.");
    expect(document.activeElement?.id).toBe('confirm-reject-7'); // focus on "Yes, reject"

    await click(buttonIn(ARTA, 'Cancel'));
    expect(el.textContent).not.toContain('Yes, reject');
    expect(document.activeElement?.id).toBe('reject-7'); // back on "Reject"
    // backend.verify(): no request was sent
  });

  it('rejects after "Yes, reject"', async () => {
    await answerList([ARTA]);
    await click(buttonIn(ARTA, 'Reject'));
    await click(buttonIn(ARTA, 'Yes, reject'));

    backend.expectOne(`${USERS_URL}/7/reject`).flush({ id: 7, status: 'REJECTED' });
    await fixture.whenStable();

    expect(names()).toEqual([]);
    expect(status()).toBe('Arta Berisha was rejected.');
  });

  it('shows a clear error and keeps the person when it fails', async () => {
    await answerList([ARTA]);
    await click(buttonIn(ARTA, 'Approve'));

    backend.expectOne(`${USERS_URL}/7/approve`).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "Couldn't approve Arta Berisha. Try again.",
    );
    expect(names()).toEqual(['Arta Berisha']); // still there
    expect(buttonIn(ARTA, 'Approve').disabled).toBe(false); // can try again
  });
});
